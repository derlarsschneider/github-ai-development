# Turns Claude Code stream-json events (read as raw lines with -R) into short log lines.
# Tool results are left out to keep the log small; texts and tool inputs are truncated.
def short($n): if length > $n then .[0:$n] + " …" else . end;

fromjson?
| if .type == "system" and .subtype == "init" then
    "▶ agent started (model \(.model // "?"))"
  elif .type == "assistant" then
    .message.content[]?
    | if .type == "text" then "💬 " + (.text | gsub("\\s+"; " ") | short(500))
      elif .type == "tool_use" then "🔧 \(.name) " + (.input | tostring | short(200))
      else empty end
  elif .type == "result" then
    "■ \(.subtype) · \(.num_turns) turns · \((.duration_ms // 0) / 1000 | floor) s"
  else empty end
