#!/usr/bin/env node
/**
 * Securely creates or updates the initial Super Admin account in Supabase Auth
 * and assigns `admin_role = 'super_admin'` without hardcoding or logging passwords.
 *
 * Usage (PowerShell):
 *   $env:ADMIN_BOOTSTRAP_EMAIL="admin@gmail.com"
 *   $env:ADMIN_BOOTSTRAP_PASSWORD="<owner-supplied-password>"
 *   node "Admin Portal/scripts/provision-super-admin.mjs"
 */
import fs from "fs";
import readline from "readline";
import { createClient } from "@supabase/supabase-js";

function loadEnvLocal() {
  if (!fs.existsSync(".env.local")) return;
  for (const line of fs.readFileSync(".env.local", "utf8").split(/\r?\n/)) {
    const idx = line.indexOf("=");
    if (idx <= 0 || line.trim().startsWith("#")) continue;
    const key = line.slice(0, idx).trim();
    const val = line.slice(idx + 1).trim();
    if (!process.env[key]) process.env[key] = val;
  }
}

function promptHidden(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.stdoutMuted = true;
    rl._writeToOutput = function _writeToOutput(str) {
      if (!rl.stdoutMuted) process.stdout.write(str);
    };
    process.stdout.write(question);
    rl.question("", (answer) => {
      rl.close();
      process.stdout.write("\n");
      resolve(answer);
    });
  });
}

async function findUserByEmail(adminClient, targetEmail) {
  let page = 1;
  while (page <= 20) {
    const { data, error } = await adminClient.auth.admin.listUsers({ page, perPage: 100 });
    if (error) throw new Error(`Auth listUsers failed: ${error.message}`);
    const match = (data?.users || []).find(
      (u) => String(u.email || "").toLowerCase() === targetEmail
    );
    if (match) return match;
    if (!data?.users || data.users.length < 100) break;
    page += 1;
  }
  return null;
}

async function main() {
  loadEnvLocal();

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) {
    console.error("Error: NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set.");
    process.exit(1);
  }

  const email = String(process.env.ADMIN_BOOTSTRAP_EMAIL || "admin@gmail.com")
    .trim()
    .toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    console.error("Error: Provide a valid administrator email.");
    process.exit(1);
  }

  let password = process.env.ADMIN_BOOTSTRAP_PASSWORD || "";
  if (!password) {
    password = await promptHidden(`Enter password for ${email} (hidden): `);
  }
  if (!password || password.length < 8) {
    console.error("Error: Password must be at least 8 characters.");
    process.exit(1);
  }

  const service = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // 1. Update existing Auth user or create once (never duplicate)
  const existing = await findUserByEmail(service, email);
  let userId;
  if (existing) {
    const { data: updated, error: updErr } = await service.auth.admin.updateUserById(existing.id, {
      password,
      email_confirm: true,
    });
    if (updErr) throw new Error(`Failed to update existing auth user: ${updErr.message}`);
    userId = updated.user.id;
    console.log(`Updated existing Supabase Auth account (${email}, ID: ${userId}).`);
  } else {
    const { data: created, error: createErr } = await service.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: "MOUAU Super Admin" },
    });
    if (createErr) throw new Error(`Failed to create auth user: ${createErr.message}`);
    userId = created.user.id;
    console.log(`Created Supabase Auth account (${email}, ID: ${userId}).`);
  }

  // 2. Ensure profile row exists and assign explicit super_admin role
  const { data: prof } = await service
    .from("profiles")
    .select("id, full_name")
    .eq("id", userId)
    .maybeSingle();

  if (!prof) {
    await service.from("profiles").insert({
      id: userId,
      email,
      full_name: "MOUAU Super Admin",
      role: "Administrator",
      account_category: "MOUAU Staff",
    });
  }

  const { error: rpcErr } = await service.rpc("provision_super_admin", {
    p_target_user_id: userId,
  });

  if (rpcErr) {
    // Direct fallback if 052 RPC doesn't exist yet, checking column availability
    const { error: updProfErr } = await service
      .from("profiles")
      .update({
        email,
        is_admin: true,
        admin_role: "super_admin",
        account_status: "active",
        suspended_until: null,
        suspension_reason: null,
      })
      .eq("id", userId);
    if (updProfErr) {
      throw new Error(
        `Auth account ready (${userId}), but Super Admin role update failed: ${updProfErr.message}. Run migration 052 first.`
      );
    }
  }

  // 3. Verify credentials & profile status cleanly without logging secret
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (anonKey) {
    const anon = createClient(supabaseUrl, anonKey, { auth: { persistSession: false } });
    const { data: signInData, error: signErr } = await anon.auth.signInWithPassword({ email, password });
    if (signErr || !signInData?.session) {
      throw new Error(`Verification sign-in failed: ${signErr?.message || "no session"}`);
    }
    await anon.auth.signOut();
  }

  const { data: verifiedProfile } = await service
    .from("profiles")
    .select("id, email, is_admin, admin_role, account_status")
    .eq("id", userId)
    .single();

  console.log("Verified Super Admin provisioning:", verifiedProfile);
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
