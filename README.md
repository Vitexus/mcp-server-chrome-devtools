# mcp-server-chrome-devtools

[chrome-devtools-mcp](https://github.com/ChromeDevTools/chrome-devtools-mcp) by Google,
packaged for Debian and [MCPRack](https://github.com/VitexSoftware/mcprack).
Upstream base: **1.17.0** (last sync 2027-01-01).

## Install

    apt install mcp-server-chrome-devtools            # server only
    apt install mcprack-mcp-server-chrome-devtools    # also register in mcprack

Needs Debian trixie or newer (Node.js >= 20.19, Chromium).

## Configuration

| Variable | Secret | Default | Meaning |
|---|---|---|---|
| `CHROME_DEVTOOLS_READ_ONLY` | no | `false` (`true` when registered by the companion package) | Open and inspect pages only |

## Differences from upstream

- Chromium is headless with a temporary profile, removed on exit.
- Private, loopback and link-local addresses are refused by a built-in filtering proxy.
  The host administrator can allow them by creating
  `/etc/mcp-server-chrome-devtools/allow-private-network`.
  This restricts the browser only; it is not a replacement for a firewall.
  While the proxy is active, source maps are off, the Node process cannot make requests
  of its own and extra command-line arguments are ignored.
- `file:` navigation is off and files can be read or written only in a per-process temporary directory.
- Usage statistics, CrUX lookups, update checks and configuration file discovery are off.
- Sensitive network headers are redacted.
- Every tool has a title and all four MCP annotation hints.

## Known limitation: mcprack service

Chromium needs its sandbox. `mcprack.service` (`NoNewPrivileges`, `RestrictNamespaces`,
`SystemCallFilter`) does not allow it, so the browser fails to start when mcprack runs
this server itself. Running it directly from an MCP client as a normal user works.
Containers need a profile that permits user namespaces.

## Tools

| Class | Tools |
|---|---|
| Read only | list_pages, select_page, wait_for, list_console_messages, get_console_message, list_network_requests, get_network_request, get_css_styles, performance_analyze_insight, … |
| Create / change the browser, not destructive | new_page, navigate_page, take_screenshot, take_snapshot, performance_start_trace, lighthouse_audit, emulate, hover, resize_page, … |
| Destructive (may change data on the visited site) | click, drag, fill, fill_form, press_key, type_text, upload_file, handle_dialog, evaluate_script, set_logpoints, close_page |

The full classification is in `src/annotate.mjs`.

Read-only mode removes everything that interacts with a page or runs caller code.
Opening and navigating pages stays available (`navigate_page`, `new_page`, `close_page`,
`take_screenshot`, `take_snapshot`, performance traces), although these are not
annotated as read only.

## Updating upstream

Change the version in `package.json`, run `npm install`, then `npm test`.
The build fails when the patched upstream code moves, and the tests fail for a new
unclassified tool. Then run `python3 -m mcprack.manifest sync server.json -- node src/launcher.mjs`.
