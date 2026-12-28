import { Badge } from "@/components/ui/badge";

export type StatusTone = "neutral" | "primary" | "success" | "warning" | "danger" | "accent";

const TONE: Record<string, StatusTone> = {
  NEW: "primary",
  CONTACTED: "accent",
  ENGAGED: "warning",
  QUALIFIED: "success",
  NURTURE: "neutral",
  CONVERTED: "success",
  LOST: "danger",
  DO_NOT_CONTACT: "danger",
  REQUESTED: "primary",
  QUOTED: "accent",
  CONFIRMED: "primary",
  SCHEDULED: "primary",
  SHOOT_COMPLETE: "accent",
  EDITING: "warning",
  READY_FOR_DELIVERY: "warning",
  DELIVERED: "success",
  ARCHIVED: "neutral",
  CANCELLED: "danger",
  NO_SHOW: "danger",
  PAID: "success",
  OPEN: "warning",
  DRAFT: "neutral",
  VOID: "danger",
  PARTIALLY_PAID: "warning",
  PARTIALLY_REFUNDED: "accent",
  REFUNDED: "danger",
  UNCOLLECTIBLE: "danger",
  AWAITING_ZELLE: "warning",
  PENDING_APPROVAL: "warning",
  APPROVED: "primary",
  SENT: "success",
  PUBLISHED: "success",
};

const LABEL: Record<string, string> = {
  DO_NOT_CONTACT: "Do not contact",
  READY_FOR_DELIVERY: "Ready for delivery",
  SHOOT_COMPLETE: "Shot",
  PARTIALLY_PAID: "Partially paid",
  PARTIALLY_REFUNDED: "Partially refunded",
  REFUNDED: "Refunded",
  NO_SHOW: "No show",
  UNCOLLECTIBLE: "Uncollectible",
  AWAITING_ZELLE: "Awaiting Zelle",
  SINGLE_FAMILY: "Single family",
  PENDING_APPROVAL: "Pending approval",
};

export function friendlyStatus(status: string) {
  if (LABEL[status]) return LABEL[status];
  return status
    .split("_")
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ");
}

export function statusTone(status: string): StatusTone {
  return TONE[status] ?? "neutral";
}

export function StatusBadge({ status }: { status: string }) {
  return (
    <Badge tone={statusTone(status)} data-testid="status-badge" data-status={status}>
      {friendlyStatus(status)}
    </Badge>
  );
}
