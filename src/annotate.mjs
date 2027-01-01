// Tool classification required by MCP-SERVER-STANDARDS §1.
// [readOnly, destructive, idempotent]
const READ = [true, false, true];
const CREATE = [false, false, false];
const ASSIGN = [false, false, true];
const MUTATE = [false, true, true];
const ACT = [false, true, false]; // irreversible / external side effects

const classes = new Map();
const add = (kind, names) => names.split(/\s+/).filter(Boolean).forEach(n => classes.set(n, kind));

add(READ, `analyze_heapsnapshot_contexts compare_heapsnapshots get_console_message
  get_css_styles get_devtools_comments get_heapsnapshot_class_nodes get_heapsnapshot_details
  get_heapsnapshot_dominators get_heapsnapshot_duplicate_strings get_heapsnapshot_edges
  get_heapsnapshot_object_details get_heapsnapshot_retainers get_heapsnapshot_retaining_paths
  get_heapsnapshot_summary get_network_request get_os_app_state get_tab_id list_3p_developer_tools
  list_console_messages list_extensions list_network_requests list_pages list_webmcp_tools
  open_devtools performance_analyze_custom_track performance_analyze_insight
  query_heapsnapshot_objects reveal_in_devtools select_page wait_for`);
add(CREATE, `install_extension install_pwa launch_pwa lighthouse_audit navigate navigate_page
  new_page performance_start_trace performance_stop_trace reload_extension resolve_devtools_comment
  screencast_start screencast_stop screenshot take_heapsnapshot take_screenshot take_snapshot`);
add(ASSIGN, `close_heapsnapshot configure_webauthn emulate hover mock_network resize_page`);
add(MUTATE, `close_page fill fill_form remove_network_mock uninstall_extension uninstall_pwa`);
add(ACT, `click click_at drag evaluate evaluate_script execute_3p_developer_tool
  execute_webmcp_tool handle_dialog press_key set_logpoints trigger_extension_action type_text
  upload_file`);

// Read-only mode: look at pages, never interact with them or run caller code.
// Opening and navigating pages stays available, otherwise there is nothing to inspect.
export const BROWSING = new Set(['navigate_page', 'new_page', 'close_page', 'take_screenshot',
  'take_snapshot', 'performance_start_trace', 'performance_stop_trace']);

export const isReadOnlyMode = (env = process.env) =>
  /^(1|true|yes|on)$/i.test((env.CHROME_DEVTOOLS_READ_ONLY ?? '').trim());

// Parameters upstream leaves undocumented.
const PARAMS = {filePath: 'Path of the file to work with.', pageIdx: 'Zero-based page of results.',
  pageSize: 'Number of results per page.', nodeId: 'Identifier of the heap snapshot node.'};
const describe = schema => Object.fromEntries(Object.entries(schema).map(([name, type]) =>
  [name, type.description ? type : type.describe(PARAMS[name] ??
    `Value of ${name.replace(/([A-Z])/g, ' $1').toLowerCase()}.`)]));

const WORDS = {'3p': 'Third-Party', css: 'CSS', devtools: 'DevTools', os: 'OS', pwa: 'PWA',
  webauthn: 'WebAuthn', webmcp: 'WebMCP', id: 'ID'};
const title = name => name.split('_')
  .map(w => WORDS[w] ?? w[0].toUpperCase() + w.slice(1)).join(' ');

export function annotateTools(tools, env = process.env) {
  const readOnlyMode = isReadOnlyMode(env);
  const result = [];
  for (const tool of tools) {
    const known = classes.get(tool.name);
    const [readOnlyHint, destructiveHint, idempotentHint] = known ?? ACT;
    if (readOnlyMode && !(known && (readOnlyHint || BROWSING.has(tool.name)))) continue;
    let {description} = tool;
    if (destructiveHint) {
      description += ' May change data on the visited site; ask the user to confirm first.';
    }
    result.push({...tool, description, schema: describe(tool.schema), annotations: {...tool.annotations,
      title: title(tool.name), readOnlyHint, destructiveHint, idempotentHint, openWorldHint: true}});
  }
  return result;
}

export const isClassified = name => classes.has(name);
