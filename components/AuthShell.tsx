import { PeopleMapsLogo } from "./Logo";
import { IconCheck } from "./icons";
import { Card, CardContent, CardHeader } from "@/components/ui/card";

const POINTS = [
  "Spots kept up to date by the people who use them",
  "Rate, review and mark places open or closed",
  "Draw zones and routes, and share the view",
];

export function AuthShell({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="page">
      <div className="flex h-full">
        <div className="flex w-full items-center justify-center px-4 md:w-1/2">
          <Card className="w-full max-w-[375px] border-border shadow-(--shadow-md)">
            <CardHeader className="items-center pt-4 text-center">
              <h2 className="font-heading text-xl font-semibold tracking-tight">
                {title}
              </h2>
            </CardHeader>
            <CardContent className="flex flex-col gap-3 px-6 pb-6">
              {children}
            </CardContent>
          </Card>
        </div>
        <div className="hidden flex-col justify-center gap-8 px-10 md:flex md:w-1/2">
          <PeopleMapsLogo size={96} />
          <ul className="auth-points">
            {POINTS.map((point) => (
              <li key={point}>
                <IconCheck size={14} />
                {point}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
