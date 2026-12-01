import { Skeleton } from "@/components/ui/skeleton";

type PageSkeletonVariant = "dashboard" | "account" | "goals" | "auth" | "app";

type PageSkeletonProps = {
  variant?: PageSkeletonVariant;
};

function PageSkeleton({ variant = "app" }: PageSkeletonProps) {
  if (variant === "auth") {
    return (
      <main className="flex flex-1 items-center justify-center bg-background p-6">
        <div className="flex w-full max-w-sm flex-col gap-4">
          <Skeleton className="mx-auto h-8 w-32" />
          <Skeleton className="h-11 rounded-xl" />
          <Skeleton className="h-11 rounded-xl" />
          <Skeleton className="h-10 rounded-xl" />
        </div>
      </main>
    );
  }

  if (variant === "dashboard") {
    return (
      <main className="flex-1 bg-background">
        <div className="mx-auto flex w-full max-w-md flex-col gap-5 p-4 pb-[calc(6rem+env(safe-area-inset-bottom))]">
          <Skeleton className="h-7 w-24" />
          <section className="flex flex-col gap-2">
            <Skeleton className="h-5 w-16" />
            <div className="grid grid-cols-2 gap-3">
              {[1, 2, 3, 4].map((item) => (
                <Skeleton key={item} className="h-24 rounded-2xl" />
              ))}
            </div>
          </section>
          <section className="flex flex-col gap-2">
            <Skeleton className="h-5 w-24" />
            <Skeleton className="h-52 rounded-2xl" />
          </section>
          <section className="flex flex-col gap-2">
            <Skeleton className="h-5 w-28" />
            <Skeleton className="h-48 rounded-2xl" />
          </section>
        </div>
      </main>
    );
  }

  const pageConfig = {
    account: {
      title: "w-32",
      blocks: ["h-32 rounded-2xl", "h-12 rounded-xl", "h-12 rounded-xl"],
    },
    goals: {
      title: "w-24",
      blocks: ["h-24 rounded-2xl", "h-12 rounded-xl", "h-12 rounded-xl", "h-12 rounded-xl"],
    },
    app: {
      title: "w-28",
      blocks: ["h-32 rounded-2xl", "h-48 rounded-2xl", "h-12 rounded-xl"],
    },
  }[variant];

  return (
    <main className="flex-1 bg-background">
      <div className="mx-auto flex w-full max-w-md flex-col gap-5 p-4 pb-[calc(6rem+env(safe-area-inset-bottom))]">
        <Skeleton className={`h-7 ${pageConfig.title}`} />
        {pageConfig.blocks.map((className, index) => (
          <Skeleton key={`${className}-${index}`} className={className} />
        ))}
      </div>
    </main>
  );
}

export { PageSkeleton };