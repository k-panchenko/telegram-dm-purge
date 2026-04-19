/**
 * Deletes incoming private (1:1) messages (never from bots; optionally skipping your Telegram contacts).
 *
 * Config: copy .env.example to .env and fill in (or set the same vars in the shell).
 *   API_ID     — from https://my.telegram.org/apps (number)
 *   API_HASH   — from the same page
 *   TG_SESSION — optional; output of client.session.save() after first login
 *   DELETE_INCOMING_FROM_NON_CONTACTS_ONLY — optional; default true (see .env.example)
 *   PRIVATE_INCOMING_ACTION — optional; default unset (delete single message only).
 *     delete_history | archive — see .env.example
 *
 * First run without TG_SESSION: enter phone, code, and 2FA if prompted; copy the printed session string.
 */

import "dotenv/config";
import readline from "readline";
import { TelegramClient } from "telegram";
import { Api } from "telegram/tl/index.js";
import { StringSession } from "telegram/sessions/index.js";
import { NewMessage } from "telegram/events/index.js";

/** @param {string | undefined} raw @param {boolean} defaultValue */
function envBool(raw, defaultValue) {
  if (raw === undefined || raw === "") return defaultValue;
  const v = raw.trim().toLowerCase();
  if (["false", "0", "no", "off"].includes(v)) return false;
  if (["true", "1", "yes", "on"].includes(v)) return true;
  return defaultValue;
}

const deleteIncomingFromNonContactsOnly = envBool(
  process.env.DELETE_INCOMING_FROM_NON_CONTACTS_ONLY,
  true,
);

/** @returns {null | "delete_history" | "archive"} */
function parsePrivateIncomingAction(raw) {
  if (raw === undefined || raw === "") return null;
  const v = raw.trim().toLowerCase().replace(/-/g, "_");
  if (v === "delete_history") return "delete_history";
  if (v === "archive") return "archive";
  console.error(
    `PRIVATE_INCOMING_ACTION must be empty, delete_history, or archive (got: ${JSON.stringify(raw)})`,
  );
  process.exit(1);
}

const privateIncomingAction = parsePrivateIncomingAction(process.env.PRIVATE_INCOMING_ACTION);

const apiId = Number(process.env.API_ID);
const apiHash = process.env.API_HASH;
const savedSession = process.env.TG_SESSION ?? "";

if (!apiId || !apiHash) {
  console.error("Set API_ID and API_HASH (see https://my.telegram.org/apps)");
  process.exit(1);
}

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

const question = (prompt) =>
  new Promise((resolve) => rl.question(prompt, resolve));

const client = new TelegramClient(new StringSession(savedSession), apiId, apiHash, {
  connectionRetries: 5,
});

await client.start({
  phoneNumber: async () => question("Phone number (international format): "),
  password: async () => question("2FA password (if any): "),
  phoneCode: async () => question("Login code from Telegram: "),
  onError: (err) => console.error(err),
});

if (!savedSession) {
  console.log("\nSave this as TG_SESSION for next runs:\n");
  console.log(client.session.save());
  console.log("");
}

/** @param {*} event */
async function resolvePrivateInputPeer(event) {
  let peer = await event.message.getInputChat();
  if (!peer) {
    peer = await client.getInputEntity(event.message.chatId);
  }
  return peer;
}

/** @param {*} event */
async function handleIncomingPrivateMessage(event) {
  const sender = await event.message.getSender();
  if (sender instanceof Api.User && sender.bot) {
    return;
  }
  if (deleteIncomingFromNonContactsOnly && sender instanceof Api.User && sender.contact) {
    return;
  }

  const inputPeer = await resolvePrivateInputPeer(event);

  if (privateIncomingAction === "delete_history") {
    await client.invoke(
      new Api.messages.DeleteHistory({
        peer: inputPeer,
        maxId: 0,
        revoke: true,
      }),
    );
    return;
  }

  await event.message.delete({ revoke: true });

  if (privateIncomingAction === "archive") {
    await client.invoke(
      new Api.folders.EditPeerFolders({
        folderPeers: [
          new Api.InputFolderPeer({
            peer: inputPeer,
            folderId: 1,
          }),
        ],
      }),
    );
  }
}

client.addEventHandler(
  async (event) => {
    if (!event.isPrivate) return;
    try {
      await handleIncomingPrivateMessage(event);
    } catch (e) {
      console.error("Failed to handle private message", event.message.id, e.message ?? e);
    }
  },
  new NewMessage({ incoming: true }),
);

process.once("SIGINT", async () => {
  console.log("\nDisconnecting…");
  await client.disconnect();
  rl.close();
  process.exit(0);
});

const modeHint = deleteIncomingFromNonContactsOnly
  ? "non-contacts only (contacts & bots kept)"
  : "all human senders (bots kept)";
const actionHint =
  privateIncomingAction === null
    ? "per-message delete only"
    : privateIncomingAction === "delete_history"
      ? "then clear full history (deleteHistory)"
      : "then archive chat";
console.log(`Listening — ${modeHint}; ${actionHint}. Ctrl+C to stop.`);
