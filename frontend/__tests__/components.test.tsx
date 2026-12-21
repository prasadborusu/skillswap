import React from "react";
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { EmptyState, ErrorState } from "@/components/ui/StateFeedback";

describe("SkillSwap UI Components", () => {
  it("renders Button and Badge cleanly", () => {
    render(
      <div>
        <Button>Find Someone to Learn From</Button>
        <Badge variant="green">Mutual Match</Badge>
      </div>
    );
    expect(screen.getByText("Find Someone to Learn From")).toBeTruthy();
    expect(screen.getByText("Mutual Match")).toBeTruthy();
  });

  it("renders EmptyState and ErrorState", () => {
    render(
      <div>
        <EmptyState title="No matches yet" description="Add skills to start" />
        <ErrorState message="Permission denied" />
      </div>
    );
    expect(screen.getByText("No matches yet")).toBeTruthy();
    expect(screen.getByText("Permission denied")).toBeTruthy();
  });
});
