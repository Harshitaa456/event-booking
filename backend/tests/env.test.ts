import { assertStartupEnv, getMissingRequiredEnv, parseCorsOrigins } from "../src/lib/env";

describe("startup environment checks", () => {
  it("reports JWT_SECRET, DATABASE_URL, and CORS_ORIGIN when they are missing or blank", () => {
    expect(
      getMissingRequiredEnv({
        JWT_SECRET: "",
        DATABASE_URL: "   ",
      })
    ).toEqual(["JWT_SECRET", "DATABASE_URL", "CORS_ORIGIN"]);
  });

  it("throws a fail-fast error naming the first missing variable", () => {
    expect(() =>
      assertStartupEnv({
        JWT_SECRET: "secret",
        DATABASE_URL: "file:./dev.db",
      })
    ).toThrow("Missing required environment variable: CORS_ORIGIN");
  });

  it("accepts a complete environment", () => {
    expect(() =>
      assertStartupEnv({
        JWT_SECRET: "secret",
        DATABASE_URL: "file:./dev.db",
        CORS_ORIGIN: "http://localhost:5173",
      })
    ).not.toThrow();
  });
});

describe("parseCorsOrigins", () => {
  it("rejects missing, empty, and whitespace-only CORS_ORIGIN instead of allowing all origins", () => {
    expect(() => parseCorsOrigins(undefined)).toThrow(/CORS_ORIGIN/);
    expect(() => parseCorsOrigins("")).toThrow(/CORS_ORIGIN/);
    expect(() => parseCorsOrigins("   ,  , ")).toThrow(/at least one valid origin/);
  });

  it("parses a comma-separated allowlist and trims each origin", () => {
    expect(parseCorsOrigins("http://localhost:5173, https://tickets.example.com ")).toEqual([
      "http://localhost:5173",
      "https://tickets.example.com",
    ]);
  });
});
