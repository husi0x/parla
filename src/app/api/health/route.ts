import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json({
      status: "ok",
      app: "parla",
      database: "reachable",
    });
  } catch (err) {
    console.error("Healthcheck error:", err);
    return NextResponse.json(
      { status: "error", app: "parla", database: "unreachable" },
      { status: 503 }
    );
  }
}
