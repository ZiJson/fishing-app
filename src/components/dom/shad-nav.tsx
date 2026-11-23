import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { clsx } from "clsx";
import {
  BookOpen,
  Camera,
  Fish,
  Package2,
  PanelLeft,
  Search,
} from "lucide-react";
import React from "react";

import { Href, Link, usePathname } from "expo-router";

export function SideBarTab({
  href,
  title,
  selected,
  icon,
}: {
  href: Href;
  title: string;
  selected?: boolean;
  icon: React.ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Link
          href={href}
          className={clsx(
            "flex h-9 w-9 items-center justify-center rounded-lg transition-colors hover:text-foreground md:h-8 md:w-8",
            selected && "bg-accent text-accent-foreground",
          )}
        >
          {icon}

          <span className="sr-only">{title}</span>
        </Link>
      </TooltipTrigger>
      <TooltipContent side="right">{title}</TooltipContent>
    </Tooltip>
  );
}

export function SheetTab({
  href,
  title,
  selected,
  icon,
}: {
  href: Href;
  title: string;
  selected?: boolean;
  icon: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className={clsx(
        "flex items-center gap-4 px-2.5 hover:text-foreground",
        selected ? "text-foreground" : "text-muted-foreground",
      )}
    >
      {icon}
      {title}
    </Link>
  );
}

function useNavSelection() {
  const pathname = usePathname();
  return {
    pathname,
    aquarium: pathname === "/" || pathname.startsWith("/(aquarium)"),
    encyclopedia: pathname.startsWith("/encyclopedia"),
    catchTab: pathname.startsWith("/catch"),
  };
}

export function SideNavigationBar() {
  const nav = useNavSelection();

  return (
    <aside className="fixed inset-y-0 left-0 z-10 hidden w-14 flex-col border-r bg-background sm:flex">
      <nav className="flex flex-col items-center gap-4 px-2 py-4">
        <Link
          href="/"
          className="flex group h-9 w-9 shrink-0 items-center justify-center gap-2 rounded-full bg-primary text-lg font-semibold text-primary-foreground md:h-8 md:w-8 md:text-base"
        >
          <Package2 className="h-4 w-4 transition-all group-hover:scale-110" />
          <span className="sr-only">釣魚人</span>
        </Link>

        <SideBarTab
          href="/"
          title="魚缸"
          icon={<Fish className="h-5 w-5" />}
          selected={nav.aquarium}
        />

        <SideBarTab
          href="/encyclopedia"
          title="圖鑑"
          icon={<BookOpen className="h-5 w-5" />}
          selected={nav.encyclopedia}
        />

        <SideBarTab
          href="/catch"
          title="紀錄"
          icon={<Camera className="h-5 w-5" />}
          selected={nav.catchTab}
        />
      </nav>
    </aside>
  );
}

function DrawerSheet() {
  const nav = useNavSelection();
  const [open, setOpen] = React.useState(false);
  const pathRef = React.useRef(nav.pathname);

  if (pathRef.current !== nav.pathname) {
    pathRef.current = nav.pathname;
    if (open) {
      setOpen(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button size="icon" variant="outline" className="sm:hidden">
          <PanelLeft className="h-5 w-5" />
          <span className="sr-only">Toggle Menu</span>
        </Button>
      </SheetTrigger>
      <SheetContent
        side="left"
        className="sm:max-w-xs"
        aria-describedby={undefined}
      >
        <SheetTitle className="sr-only">Navigation</SheetTitle>
        <nav className="grid gap-6 text-lg font-medium p-6">
          <Link
            href="/"
            className="group flex h-10 w-10 shrink-0 items-center justify-center gap-2 rounded-full bg-primary text-lg font-semibold text-primary-foreground md:text-base"
          >
            <Package2 className="h-5 w-5 transition-all group-hover:scale-110" />
            <span className="sr-only">釣魚人</span>
          </Link>

          <SheetTab
            href="/"
            title="魚缸"
            icon={<Fish className="h-5 w-5" />}
            selected={nav.aquarium}
          />
          <SheetTab
            href="/encyclopedia"
            title="圖鑑"
            icon={<BookOpen className="h-5 w-5" />}
            selected={nav.encyclopedia}
          />
          <SheetTab
            href="/catch"
            title="紀錄"
            icon={<Camera className="h-5 w-5" />}
            selected={nav.catchTab}
          />
        </nav>
      </SheetContent>
    </Sheet>
  );
}

export function Header() {
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-4 border-b bg-background px-4 sm:static sm:h-auto sm:border-0 sm:bg-transparent sm:px-6">
      <DrawerSheet />
      <Breadcrumb className="hidden md:flex">
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink asChild>
              <Link href="/">魚缸</Link>
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbLink asChild>
              <Link href="/encyclopedia">圖鑑</Link>
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage>釣魚人</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
      <div className="relative ml-auto flex-1 md:grow-0">
        <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
        <Input
          type="search"
          placeholder="Search..."
          className="w-full rounded-lg bg-background pl-8 md:w-[200px] lg:w-[320px]"
        />
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="outline"
            size="icon"
            className="overflow-hidden rounded-full"
          >
            <img
              src={require("@/assets/evanbacon.avif")}
              width={36}
              height={36}
              alt="Avatar"
              className="overflow-hidden rounded-full"
            />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuLabel>My Account</DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem>Settings</DropdownMenuItem>
          <DropdownMenuItem>Support</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem>Logout</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  );
}
