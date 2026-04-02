# telegram-dm-purge

Small [GramJS](https://gram.js.org/) utility that connects to Telegram as **your user account** and **automatically deletes incoming private messages**. By default (`DELETE_INCOMING_FROM_NON_CONTACTS_ONLY=true`), it only removes DMs from people **not** in your Telegram **Contacts**; you can turn that off to delete **all** incoming private messages.

Groups, channels, and outgoing messages are not affected.

## Requirements

- [Node.js](https://nodejs.org/) 18+ (tested with modern Node; ESM is used)
- A Telegram user account and API credentials from [my.telegram.org](https://my.telegram.org/apps)

## Install

```bash
npm install
```

## Configuration

1. Copy the example env file and edit it:

   ```bash
   cp .env.example .env
   ```

2. Fill in:

   | Variable     | Required | Description |
   | ------------ | -------- | ----------- |
   | `API_ID`     | Yes      | Numeric application id from *API development tools* |
   | `API_HASH`   | Yes      | `api_hash` from the same page |
   | `TG_SESSION` | No       | Session string from the first successful login (see below). If omitted, the script runs the interactive login flow. |
   | `DELETE_INCOMING_FROM_NON_CONTACTS_ONLY` | No | Feature flag: `true` (default) deletes only from users **not** in your Contacts; `false` deletes **every** incoming private message, including from contacts. Accepts `true`/`false`, `1`/`0`, `yes`/`no`, `on`/`off`. |
   | `PRIVATE_INCOMING_ACTION` | No | **Default: unset** — only deletes each matching incoming message (`messages.deleteMessages`-style via GramJS). Set to `delete_history` to call `messages.deleteHistory` for that private chat (`maxId: 0`, `revoke: true`) so the whole thread is cleared instead of leaving an empty chat. Set to `archive` to delete the message, then move the chat to **Archived** (`folders.editPeerFolders`, folder id `1`). Invalid values cause the script to exit with an error. |

   Values in the shell override `.env` (dotenv does not overwrite existing environment variables).

3. Keep `.env` private. It is listed in `.gitignore` so it is not committed by default.

## First login

On the first run, leave `TG_SESSION` empty. The script will prompt for:

1. Phone number (international format, e.g. `+441234567890`)
2. Login code from Telegram
3. Two-factor password, if your account uses 2FA

When login succeeds, the script prints a **session string**. Add it to `.env` as `TG_SESSION` so later runs skip the prompts.

## Run

```bash
npm run delete-private
```

Stop with `Ctrl+C` (disconnects cleanly).

You can also run:

```bash
node delete-private-incoming.mjs
```

## Behavior

- **Private chats only** — not groups or channels.
- **Incoming messages only** — messages you send are not handled by this logic.
- **`DELETE_INCOMING_FROM_NON_CONTACTS_ONLY` (default `true`)** — when enabled, if the sender is a Telegram user with the `contact` flag (in your Contacts), the message is **not** deleted. When set to `false`, that filter is off and **all** incoming private messages are deleted (including from contacts).
- **`PRIVATE_INCOMING_ACTION` (default unset)** — controls what happens after a message matches the rules above:
  - **Unset** — delete only that message (`revoke` where allowed).
  - **`delete_history`** — clear the entire private chat history for that peer (no separate per-message delete; uses `messages.deleteHistory` with `revoke`).
  - **`archive`** — delete the incoming message, then archive the chat so it leaves the main inbox (Telegram’s archived folder, id `1`).
- **Revocation** — `revoke: true` is used where the API allows (typical private chats: removed for both sides when permitted).

“Contact” means someone in your Telegram **Contacts** list, not merely “someone you have chatted with.”

## Limitations

- Uses the MTProto **user** session, not the Bot API. Behavior follows Telegram’s rules for user clients (rate limits, which messages can be revoked, etc.).
- Some system or special messages may fail to delete; errors are logged to the console.
- If the API returns a partial user without the `contact` flag, classification might be wrong in edge cases.

## License

ISC (see `package.json`).
