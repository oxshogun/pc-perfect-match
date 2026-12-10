import { ExternalLink } from "lucide-react";
import { amazonPartUrl, hasAmazonListing, type AmazonLinkPart } from "@/lib/pc/amazon";
import { cn } from "@/lib/utils";

interface Props {
  part: AmazonLinkPart;
  className?: string;
}

export function AmazonPartLink({ part, className }: Props) {
  const direct = hasAmazonListing(part);
  const action = direct ? "View" : "Find";

  return (
    <a
      href={amazonPartUrl(part)}
      target="_blank"
      rel="noopener noreferrer"
      title={`${action} ${part.name} on Amazon (opens in a new tab)`}
      aria-label={`${action} ${part.name} on Amazon (opens in a new tab)`}
      onClick={(event) => event.stopPropagation()}
      className={cn(
        "inline-flex min-w-0 items-center gap-1.5 text-foreground transition-colors hover:text-primary",
        className,
      )}
    >
      <span className="truncate">{part.name}</span>
      <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
    </a>
  );
}
