-- ============================================================================
-- MOUAU Connect — Migration 072: Community Pinned Posts & Owner/Admin Moderation
-- Adds pinning columns to public.community_posts and lets the Community Owner
-- (and Owner-Authorised Community Admins) pin/unpin or delete posts inside
-- their community. Ordinary members cannot pin or delete other users' posts.
-- ============================================================================

alter table public.community_posts
  add column if not exists is_pinned boolean not null default false;

alter table public.community_posts
  add column if not exists pinned_at timestamptz;

alter table public.community_posts
  add column if not exists pinned_by uuid references auth.users(id) on delete set null;

create index if not exists community_posts_slug_pinned_idx
  on public.community_posts (community_slug, is_pinned desc, pinned_at desc, created_at desc);

-- Allow Community Owners and Owner-Authorised Admins to delete any post in their community
drop policy if exists "Authors delete own posts" on public.community_posts;
drop policy if exists "Authors and community managers delete posts" on public.community_posts;
create policy "Authors and community managers delete posts"
  on public.community_posts for delete to authenticated
  using (
    auth.uid() = author_id
    or exists (
      select 1
      from public.communities c
      where c.slug = community_posts.community_slug
        and (
          c.admin_id = auth.uid()
          or auth.uid() = any(coalesce(c.authorized_admin_ids, '{}'::uuid[]))
        )
    )
  );

-- Allow Community Owners and Owner-Authorised Admins to pin/unpin posts in their community
drop policy if exists "Community managers pin posts" on public.community_posts;
create policy "Community managers pin posts"
  on public.community_posts for update to authenticated
  using (
    exists (
      select 1
      from public.communities c
      where c.slug = community_posts.community_slug
        and (
          c.admin_id = auth.uid()
          or auth.uid() = any(coalesce(c.authorized_admin_ids, '{}'::uuid[]))
        )
    )
  )
  with check (
    exists (
      select 1
      from public.communities c
      where c.slug = community_posts.community_slug
        and (
          c.admin_id = auth.uid()
          or auth.uid() = any(coalesce(c.authorized_admin_ids, '{}'::uuid[]))
        )
    )
  );
