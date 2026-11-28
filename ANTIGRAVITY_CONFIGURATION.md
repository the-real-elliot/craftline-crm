# CRAFTLINE — Antigravity Environment Configuration

**Last Audited:** 2026-11-26  

---

## 1. Workspace vs. Global Configuration Summary

### Workspace-Level Configurations (Inside `c:\Users\soura\Desktop\CRAFTLINE`)
- **`AGENTS.md`:** Present at project root. Contains the Next.js 16 agent rules block (`<!-- BEGIN:nextjs-agent-rules -->` pointing to `node_modules/next/dist/docs/`). *Note: Re-generated/verified by `next dev`.*
- **Workspace `.gemini/` / `.agent/` / `.antigravity/`:** **None present** in the project root.
- **Workspace `GEMINI.md`:** **None present** in the project root.
- **Workspace Custom Skills / Agents / Workflows:** **None** stored inside the repository; all custom skills are installed **globally** in the user profile.

### Global Antigravity Configurations (`%USERPROFILE%\.gemini\`)
- **`%USERPROFILE%\.gemini\config\config.json`:**
  - **Plugins:** `swarm` (`enabled: true`)
  - **Sidecars:** `swarm/swarm_board`
  - **User Settings:** `autoExecutionPolicy: "CASCADE_COMMANDS_AUTO_EXECUTION_AUTO"`, `enableTerminalSandbox: true`, `nonWorkspaceFileAccessPolicy: "AGENT_SETTING_POLICY_ASK"`, `permissionPreset: "AGENT_PERMISSION_PRESET_AUTO"`, `useAiCredits: true`, `globalPermissionGrants` (allows reading `mcp_config.json`).
- **`%USERPROFILE%\.gemini\config\mcp_config.json`:**
  - `mcpServers` is currently **empty** (no external MCP servers configured).
- **`%USERPROFILE%\.gemini\config\skills\`:**
  - Contains **38 user-installed global skills** (see [SKILLS_INVENTORY.md](./SKILLS_INVENTORY.md) for the complete list).
- **`%USERPROFILE%\.gemini\antigravity\builtin\skills\`:**
  - Built-in Antigravity skills (automatically included with a fresh Antigravity installation — do not need manual copying).

---

## 2. What Transfers Automatically vs. Manually

| Item | Transfers via Git? | Action Required on New Laptop |
| :--- | :--- | :--- |
| `AGENTS.md` | Yes (tracked in repo) | None if cloned/copied with repo |
| Global Skills (`~/.gemini/config/skills/*`) | **No** | Copy `%USERPROFILE%\.gemini\config\skills\` from old laptop to new laptop |
| Global Config (`~/.gemini/config/config.json`) | **No** | Copy `config.json` (or re-enable `swarm` plugin & preferences in Antigravity Settings) |
| MCP Config (`~/.gemini/config/mcp_config.json`) | **No** | Currently empty; copy if you add servers later |
| Builtin Skills (`~/.gemini/antigravity/builtin/skills/`) | **No** | Provided automatically by fresh Antigravity installation |
| Plugin Accounts (Google/Firebase/Cloudflare auth) | **No** | Re-authenticate in Antigravity Plugins Manager & CLI (`firebase login`, `wrangler login`) |
