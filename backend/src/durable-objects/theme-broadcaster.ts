import { DurableObject } from "cloudflare:workers";

type ThemeBroadcasterEnv = {
  THEME_BROADCASTER: DurableObjectNamespace<ThemeBroadcaster>;
};

export class ThemeBroadcaster extends DurableObject<ThemeBroadcasterEnv> {
  async fetch(request: Request): Promise<Response> {
    const upgrade = request.headers.get("Upgrade")?.toLowerCase();
    if (upgrade === "websocket") {
      const pair = new WebSocketPair();
      this.ctx.acceptWebSocket(pair[1]);
      return new Response(null, { status: 101, webSocket: pair[0] });
    }

    const url = new URL(request.url);
    if (url.pathname === "/broadcast" && request.method === "POST") {
      let version: number | null = null;
      try {
        const body = (await request.json()) as { version?: unknown };
        if (typeof body.version === "number") version = body.version;
      } catch {
        // ignore malformed broadcast payloads
      }
      if (version === null) {
        return new Response("Missing version", { status: 400 });
      }
      const message = JSON.stringify({ type: "themes.changed", version });
      for (const socket of this.ctx.getWebSockets()) {
        try {
          socket.send(message);
        } catch {
          // Drop sockets that can no longer receive.
        }
      }
      return new Response("ok", { status: 200 });
    }

    return new Response("Not found", { status: 404 });
  }

  webSocketMessage(_socket: WebSocket, _data: string | ArrayBuffer): void {
    // Clients only receive broadcasts; ignore inbound messages.
  }

  webSocketClose(_socket: WebSocket): void {
    // Nothing to clean up beyond the socket itself.
  }
}
