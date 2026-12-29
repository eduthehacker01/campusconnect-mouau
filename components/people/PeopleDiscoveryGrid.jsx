"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { PersonCard } from "@/components/cards/PublicCards";

function norm(val) {
  return String(val || "").trim().toLowerCase();
}

export function PeopleDiscoveryGrid({ people }) {
  const { user, profile } = useAuthGate();
  const [followGraph, setFollowGraph] = useState(null);
  const [chatPeers, setChatPeers] = useState(null);

  useEffect(() => {
    let active = true;
    const supabase = getSupabaseBrowserClient();
    if (!supabase || !user?.id) {
      setFollowGraph(null);
      setChatPeers(null);
      return;
    }

    Promise.all([
      supabase
        .from("user_follows")
        .select("follower_id, target_username")
        .limit(2000),
      supabase
        .from("direct_messages")
        .select("sender_id, sender_username, recipient_id, recipient_username")
        .or(`sender_id.eq.${user.id},recipient_id.eq.${user.id}`)
        .limit(2000),
    ]).then(([followsRes, messagesRes]) => {
      if (!active) return;

      if (!followsRes.error && Array.isArray(followsRes.data)) {
        const myUsername = norm(profile?.username || user?.user_metadata?.username);
        const myFollowing = new Set();
        const myFollowers = new Set();
        const followersByUsername = new Map();
        const followingByFollowerId = new Map();

        for (const row of followsRes.data) {
          const fid = row.follower_id;
          const tUser = norm(row.target_username);
          if (!fid || !tUser) continue;

          if (!followersByUsername.has(tUser)) {
            followersByUsername.set(tUser, new Set());
          }
          followersByUsername.get(tUser).add(fid);

          if (!followingByFollowerId.has(fid)) {
            followingByFollowerId.set(fid, new Set());
          }
          followingByFollowerId.get(fid).add(tUser);

          if (fid === user.id) myFollowing.add(tUser);
          if (myUsername && tUser === myUsername) myFollowers.add(fid);
        }

        setFollowGraph({
          myFollowing,
          myFollowers,
          followersByUsername,
          followingByFollowerId,
        });
      }

      if (!messagesRes.error && Array.isArray(messagesRes.data)) {
        const ids = new Set();
        const usernames = new Set();

        for (const msg of messagesRes.data) {
          if (msg.sender_id === user.id) {
            if (msg.recipient_id && msg.recipient_id !== user.id) {
              ids.add(msg.recipient_id);
            }
            const rUser = norm(msg.recipient_username);
            if (rUser) usernames.add(rUser);
          } else if (msg.recipient_id === user.id) {
            if (msg.sender_id && msg.sender_id !== user.id) {
              ids.add(msg.sender_id);
            }
            const sUser = norm(msg.sender_username);
            if (sUser) usernames.add(sUser);
          }
        }

        setChatPeers({ ids, usernames });
      }
    });

    return () => {
      active = false;
    };
  }, [user?.id, profile?.username, user?.user_metadata?.username]);

  const handleFollowChange = useCallback((targetUsername, nextFollowing) => {
    const clean = norm(targetUsername);
    if (!clean) return;
    setFollowGraph((prev) => {
      const base = prev || {
        myFollowing: new Set(),
        myFollowers: new Set(),
        followersByUsername: new Map(),
        followingByFollowerId: new Map(),
      };
      const nextMyFollowing = new Set(base.myFollowing);
      if (nextFollowing) nextMyFollowing.add(clean);
      else nextMyFollowing.delete(clean);
      return { ...base, myFollowing: nextMyFollowing };
    });
  }, []);

  const ranked = useMemo(() => {
    if (!Array.isArray(people) || people.length === 0) return [];
    if (!user?.id && !profile) {
      return people.map((person) => ({
        person,
        score: 0,
        matchReasons: [],
        isFollowing: false,
      }));
    }

    const myDept = norm(profile?.department);
    const myCollege = norm(profile?.college || profile?.faculty);
    const myLocation = norm(profile?.campus_location);
    const myLevel = norm(profile?.level);
    const myInterests = new Set(
      Array.isArray(profile?.interests)
        ? profile.interests.map((tag) => norm(tag)).filter(Boolean)
        : []
    );

    const scored = [];
    people.forEach((person, index) => {
      if (user?.id && person.id === user.id) {
        return;
      }

      const pUser = norm(person.username);
      const youFollow = Boolean(followGraph?.myFollowing.has(pUser));
      const hasChatted = Boolean(
        chatPeers &&
          ((person.id && chatPeers.ids.has(person.id)) ||
            (pUser && chatPeers.usernames.has(pUser)))
      );

      // Hide users you already follow AND already have a chat with (keep unmessaged follows + new people)
      if (youFollow && hasChatted) {
        return;
      }

      let score = 0;
      const matchReasons = [];

      // 1. Shared interests
      const theirInterests = Array.isArray(person.interests) ? person.interests : [];
      const sharedInterests = theirInterests.filter((tag) => myInterests.has(norm(tag)));
      if (sharedInterests.length > 0) {
        score += 30 * Math.min(sharedInterests.length, 4);
        matchReasons.push(
          sharedInterests.length === 1
            ? `Shared interest: #${sharedInterests[0]}`
            : `${sharedInterests.length} shared interests`
        );
      }

      // 2. Same department
      if (myDept && norm(person.department) === myDept) {
        score += 40;
        matchReasons.push("Same department");
      } else if (myCollege && norm(person.college || person.faculty) === myCollege) {
        // 3. Same college / faculty
        score += 18;
        matchReasons.push("Same college");
      }

      // 4. Mutual followers / direct follow graph overlap
      if (followGraph) {
        const theirFollowers = followGraph.followersByUsername.get(pUser) || new Set();
        const theirFollowing = followGraph.followingByFollowerId.get(person.id) || new Set();

        let mutualCount = 0;
        // People who follow both you and this person
        for (const fid of theirFollowers) {
          if (fid !== user?.id && fid !== person.id && followGraph.myFollowers.has(fid)) {
            mutualCount += 1;
          }
        }
        // Accounts that both you and this person follow
        for (const t of theirFollowing) {
          if (t !== pUser && followGraph.myFollowing.has(t)) {
            mutualCount += 1;
          }
        }

        if (mutualCount > 0) {
          score += 22 * Math.min(mutualCount, 3);
          matchReasons.push(
            mutualCount === 1
              ? "1 mutual connection"
              : `${mutualCount} mutual connections`
          );
        }

        const followsYou = followGraph.myFollowers.has(person.id);
        if (youFollow && followsYou) {
          score += 20;
          matchReasons.push("Mutual follow");
        } else if (followsYou) {
          score += 14;
          matchReasons.push("Follows you");
        }
      }

      // 5. Same campus location & academic level (keep location as quiet ranking boost without badge)
      if (myLocation && norm(person.campus_location) === myLocation) {
        score += 12;
      }
      if (myLevel && norm(person.level) === myLevel) {
        score += 8;
        if (matchReasons.length < 2) matchReasons.push(`Level ${person.level}`);
      }

      scored.push({
        person,
        score,
        index,
        matchReasons: matchReasons.slice(0, 2),
        isFollowing: youFollow,
      });
    });

    scored.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.index - b.index;
    });

    return scored;
  }, [people, user?.id, profile, followGraph, chatPeers]);

  const hasPersonalizedMatches = Boolean(
    (user?.id || profile) && ranked.some((entry) => entry.score > 0)
  );

  if (ranked.length === 0) {
    return (
      <div className="surface-panel p-6 text-center">
        <p className="text-sm font-semibold text-white">
          You&apos;re already connected with everyone here
        </p>
        <p className="mt-1 text-xs text-slate-400">
          People you already follow and chat with appear in your Chats and Communities &amp; Network list.
        </p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <Link href="/dashboard/messages" className="btn-primary px-4 py-2 text-xs">
            Open Chats
          </Link>
          <Link href="/dashboard/communities" className="btn-secondary px-4 py-2 text-xs">
            People You Follow
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-w-0 w-full space-y-4">
      {hasPersonalizedMatches && (
        <div className="flex min-w-0 items-center justify-between gap-2 rounded-xl border border-brand-500/25 bg-brand-600/10 px-3.5 py-2 text-xs text-brand-300">
          <span className="break-words">
            Prioritizing people in your department, with shared interests, and mutual connections first.
          </span>
        </div>
      )}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 [&>*]:min-w-0">
        {ranked.map(({ person, matchReasons, isFollowing }) => (
          <PersonCard
            key={person.id}
            person={person}
            matchReasons={matchReasons}
            initialIsFollowing={user?.id ? isFollowing : false}
            onFollowChange={handleFollowChange}
          />
        ))}
      </div>
    </div>
  );
}
