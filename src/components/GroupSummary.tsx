import { accountGroups } from "../groups";
import type { AccountSummary } from "../types";

/** 概览只占一行，悬停和详情面板显示完整名称。 */
export function GroupSummary({
  account,
  fallback = "未分组",
}: {
  account: AccountSummary;
  fallback?: string;
}) {
  const groups = accountGroups(account);
  if (!groups.length) return fallback;
  return (
    <span className="group-summary" title={groups.join(" · ")}>
      <span>{groups.slice(0, 2).join(" · ")}</span>
      {groups.length > 2 && <b>+{groups.length - 2}</b>}
    </span>
  );
}
