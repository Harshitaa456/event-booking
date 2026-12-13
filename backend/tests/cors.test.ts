import request from "supertest";
import app from "../src/app";

describe("CORS Configuration", () => {
  it("does not allow all origins and does not echo a disallowed Origin", async () => {
    const res = await request(app)
      .get("/")
      .set("Origin", "http://malicious-site.com");

    expect(res.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("allows the configured frontend origin", async () => {
    const res = await request(app).get("/").set("Origin", "http://localhost:5173");

    expect(res.headers["access-control-allow-origin"]).toBe("http://localhost:5173");
  });
});
