import http from "node:http";
import net from "node:net";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it, vi } from "vitest";
import { anonymizeProxy, closeAnonymizedProxy } from "proxy-chain";
import { startLocalForwarder } from "../src/forwarder.js";

vi.mock("proxy-chain", async (importOriginal) => {
  const actual = await importOriginal<typeof import("proxy-chain")>();
  return {
    ...actual,
    anonymizeProxy: vi.fn(actual.anonymizeProxy),
    closeAnonymizedProxy: vi.fn(actual.closeAnonymizedProxy),
  };
});

const cleanup: Array<() => Promise<void> | void> = [];
afterEach(async () => {
  while (cleanup.length) await cleanup.pop()!();
});

/** A fake authenticated upstream proxy that records each CONNECT's Proxy-Authorization. */
async function fakeUpstream() {
  const seen: Array<{ target: string; auth: string | undefined }> = [];
  const server = http.createServer();
  const sockets = new Set<net.Socket>();
  server.on("connection", (s) => {
    sockets.add(s);
    s.on("close", () => sockets.delete(s));
  });
  server.on("connect", (req, clientSocket) => {
    seen.push({ target: req.url ?? "", auth: req.headers["proxy-authorization"] as string | undefined });
    clientSocket.write("HTTP/1.1 200 Connection Established\r\n\r\n");
    clientSocket.on("data", () => clientSocket.end("PONG"));
  });
  await new Promise<void>((resolve, reject) => server.once("error", reject).listen(0, "127.0.0.1", resolve));
  cleanup.push(() => {
    for (const s of sockets) s.destroy();
    server.close();
  });
  return { port: (server.address() as AddressInfo).port, seen };
}

function connectThrough(port: number, target: string, headers = ""): Promise<{ head: string; body: string }> {
  return new Promise((resolve, reject) => {
    const s = net.connect(port, "127.0.0.1", () => s.write(`CONNECT ${target} HTTP/1.1\r\nHost: ${target}\r\n${headers}\r\n`));
    let buf = "";
    let sent = false;
    s.on("data", (d) => {
      buf += d.toString();
      if (!sent && buf.includes("\r\n\r\n")) {
        sent = true;
        s.write("PING");
      }
    });
    s.on("close", () => {
      const [head = "", body = ""] = buf.split("\r\n\r\n");
      resolve({ head, body });
    });
    s.on("error", reject);
    setTimeout(() => s.destroy(), 3000);
  });
}

describe("startLocalForwarder", () => {
  it("uses remote DNS for SOCKS5 upstreams while keeping the local proxy HTTP", async () => {
    vi.mocked(anonymizeProxy).mockResolvedValueOnce("http://127.0.0.1:12345");
    vi.mocked(closeAnonymizedProxy).mockResolvedValueOnce(true);
    const fwd = await startLocalForwarder({ server: "socks5://gateway.test:1080", username: "u", password: "p" });
    cleanup.push(fwd.close);
    expect(anonymizeProxy).toHaveBeenLastCalledWith({ url: "socks5h://u:p@gateway.test:1080", port: 0 });
    expect(fwd.proxy.server).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
  });

  it("returns a credential-less loopback proxy and relays CONNECT with Proxy-Authorization", async () => {
    const up = await fakeUpstream();
    const fwd = await startLocalForwarder({
      server: `http://127.0.0.1:${up.port}`,
      username: "user-country-us-sid-abc",
      password: "p@ss/word",
    });
    cleanup.push(() => fwd.close());

    expect(fwd.proxy.server).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
    expect(fwd.proxy).not.toHaveProperty("username");
    expect(fwd.proxy).not.toHaveProperty("password");

    const port = Number(new URL(fwd.proxy.server).port);
    const res = await connectThrough(port, "example.com:443");
    expect(res.head).toMatch(/^HTTP\/1\.1 200/);
    expect(res.body).toContain("PONG");

    expect(up.seen).toHaveLength(1);
    expect(up.seen[0]!.target).toBe("example.com:443");
    const expected = "Basic " + Buffer.from("user-country-us-sid-abc:p@ss/word").toString("base64");
    expect(up.seen[0]!.auth).toBe(expected);
  });

  it("keeps bypass and close() is idempotent and frees the port", async () => {
    const up = await fakeUpstream();
    const fwd = await startLocalForwarder({ server: `http://127.0.0.1:${up.port}`, username: "u", password: "p", bypass: "*.local" });
    expect(fwd.proxy.bypass).toBe("*.local");
    const port = Number(new URL(fwd.proxy.server).port);
    await fwd.close();
    await fwd.close();
    await expect(connectThrough(port, "example.com:443")).rejects.toBeDefined();
  });
});
