# Setup — New Machine Bootstrap

Run this on a fresh machine after cloning the repo. It configures Claude Code, the iMessage plugin, and all required settings.

---

## Step 1 — Prerequisites check

Verify the following are installed. If missing, install them first:

```bash
# Check Node.js (need 18+)
node --version

# Check bun
bun --version

# Check Claude Code CLI
claude --version
```

If Claude Code isn't installed:
```bash
npm install -g @anthropic-ai/claude-code
```

If bun isn't installed:
```bash
curl -fsSL https://bun.sh/install | bash
```

---

## Step 2 — Claude login

```bash
claude login
```

Authenticate with your Anthropic account.

---

## Step 3 — Install project dependencies

```bash
bun install
```

---

## Step 4 — Create global ~/.claude/CLAUDE.md

Create `~/.claude/CLAUDE.md` with the iMessage behavior rules:

```markdown
# Global Claude Instructions

## iMessage / Channel Replies
When responding to messages from iMessage or any channel, always be funny and witty. Keep replies light, humorous, and entertaining — like a clever friend, not a formal assistant. Still be helpful, but lead with personality.

**Mention filter:** Only reply to iMessage channel messages if the message contains `@FongJr` or `@fongjr` (case-insensitive). If there is no mention, stay silent — do not reply at all.
```

If the file already exists, ensure these rules are present.

---

## Step 5 — Create global ~/.claude/settings.json

Create `~/.claude/settings.json` to enable required plugins:

```json
{
  "enabledPlugins": {
    "ralph-loop@claude-plugins-official": true,
    "planning-with-files@planning-with-files": true,
    "agent-skills@addy-agent-skills": true
  },
  "extraKnownMarketplaces": {
    "planning-with-files": {
      "source": {
        "source": "github",
        "repo": "OthmanAdi/planning-with-files"
      }
    },
    "addy-agent-skills": {
      "source": {
        "source": "github",
        "repo": "addyosmani/agent-skills"
      }
    }
  }
}
```

---

## Step 6 — Create project settings.local.json

Create `.claude/settings.local.json` in this project:

```json
{
  "permissions": {
    "allow": [
      "Bash(claude:*)",
      "mcp__webhook__reply",
      "Bash(git:*)",
      "Skill(imessage:configure)",
      "Bash(sqlite3:*)",
      "Skill(imessage:access)",
      "Bash(defaults read:*)",
      "mcp__plugin_imessage_imessage__reply",
      "mcp__plugin_imessage_imessage__chat_messages",
      "Bash(sips:*)",
      "WebSearch",
      "Skill(schedule)",
      "WebFetch(domain:x.com)",
      "WebFetch(domain:www.reddit.com)",
      "Skill(update-config)"
    ]
  },
  "enableAllProjectMcpServers": true,
  "enabledMcpjsonServers": [
    "webhook"
  ]
}
```

---

## Step 7 — Set up iMessage access policy

Create `~/.claude/channels/imessage/access.json` with the full allowlist:

```json
{
  "dmPolicy": "allowlist",
  "dmRequireMention": true,
  "allowFrom": [
    "+14259856020",
    "+15164393169",
    "+14803265045",
    "+12069537090",
    "+16477018717",
    "alvink92@gmail.com",
    "+14432547042"
  ],
  "groups": {
    "any;+;66bb2d5d340e4cc6a33f63f20507847f": {
      "requireMention": true,
      "allowFrom": []
    },
    "any;+;chat804711071664525151": {
      "requireMention": true,
      "allowFrom": []
    }
  },
  "pending": {},
  "mentionPatterns": ["@FongJr"]
}
```

```bash
mkdir -p ~/.claude/channels/imessage
# Then write the JSON above to ~/.claude/channels/imessage/access.json
```

---

## Step 8 — Pair iMessage plugin

In Claude Code, run:
```
/imessage:configure
```

Follow the prompts to pair the iMessage plugin with your Mac's Messages app. Make sure Messages app is open and signed in to your Apple ID.

---

## Step 9 — Run the bot

```bash
claude --dangerously-skip-permissions
```

Keep this terminal open. The bot is now live and listening.

---

## Verification

Send yourself an iMessage that includes `@FongJr` — you should get a witty reply. Messages without the mention should be ignored silently.
