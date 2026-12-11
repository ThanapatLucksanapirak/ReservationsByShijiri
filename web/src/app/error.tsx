"use client";

import { useEffect } from "react";
import { Button, EmptyState } from "@/components/ui";

export default function ErrorPage({
  error,
  retry,
  reset,
}: {
  error: unknown;
  /** Next 16.5+: re-fetches and re-renders the segment. */
  retry?: () => void;
  /** Older name for the same recovery function. */
  reset?: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  const tryAgain = retry ?? reset;

  return (
    <main id="main" className="flex min-h-dvh items-center justify-center bg-bg-grouped px-4">
      <div role="alert">
        <EmptyState
          icon="alert"
          titleAs="h1"
          title="Something went wrong"
          body="This screen hit a problem. Your demo data is safe in memory; try again or go back home."
          action={
            <>
              {tryAgain && <Button onClick={() => tryAgain()}>Try again</Button>}
              <Button href="/" variant="tinted">
                Demo home
              </Button>
            </>
          }
        />
      </div>
    </main>
  );
}
