import type { Metadata } from "next";
import { Button, EmptyState } from "@/components/ui";
import { MockRibbon } from "@/components/shell/MockRibbon";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col bg-bg-grouped">
      <MockRibbon />
      <main id="main" className="flex flex-1 items-center justify-center px-4">
        <EmptyState
          icon="search"
          titleAs="h1"
          title="We can’t find that page"
          body="The link may be old, or the demo data was reset. Head back and try again."
          action={
            <>
              <Button href="/">Demo home</Button>
              <Button href="/book" variant="tinted">
                Book a table
              </Button>
            </>
          }
        />
      </main>
    </div>
  );
}
