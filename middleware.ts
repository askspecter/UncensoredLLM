import { NextResponse, type NextRequest } from "next/server";

// The old trade.* and launch.* subdomains and beeper.trade now land on the home page.
export function middleware(req: NextRequest) {
  const host = req.headers.get("host")?.split(":")[0] ?? "";
  if (/^(trade|launch)\./.test(host) || /(^|\.)beeper\.trade$/.test(host)) return NextResponse.redirect("https://www.usebeeper.io/", 308);
  return NextResponse.next();
}

export const config = { matcher: "/" };
