"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const VISIBLE_SKILL_LIMIT = 20;

export function ProfileSkillsBadges({ items }: { items: string[] }) {
  const [expanded, setExpanded] = useState(false);
  if (!items.length) return null;

  const hasMore = items.length > VISIBLE_SKILL_LIMIT;
  const visible = expanded || !hasMore ? items : items.slice(0, VISIBLE_SKILL_LIMIT);

  return (
    <div className="sm:col-span-2">
      <dt className="text-muted-foreground">Skills</dt>
      <dd className="mt-1.5 flex flex-wrap gap-1.5">
        {visible.map((skill) => (
          <Badge key={skill} variant="secondary" className="font-normal">
            {skill}
          </Badge>
        ))}
        {hasMore ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-xs text-muted-foreground"
            onClick={() => setExpanded((prev) => !prev)}
          >
            {expanded ? "Show less" : `Show all (${items.length})`}
          </Button>
        ) : null}
      </dd>
    </div>
  );
}