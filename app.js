import express from "express";
import { createServer } from "http";
import { WebSocketServer } from "ws";
import { GameManager } from "./tycoon.js";

const app = express();
const server = createServer(app);

app.use(express.static("public"));

const PORT = 1967;

// app.get("/", (req, res) => {});

class ConnectionManager {
  constructor() {
    this.clients = new Map();
  }
  addClient(ws) {
    this.clients.set(ws, { ws, gm: new GameManager() });
    console.log(`Client added`);
  }
  removeClient(ws) {
    this.clients.delete(ws);
    console.log(`Client removed`);
  }
}
const connectionManager = new ConnectionManager();

const wss = new WebSocketServer({ server, clientTracking: true });

wss.on("connection", function connection(ws, request) {
  connectionManager.addClient(ws);

  const client = connectionManager.clients.get(ws);
  client.id = request.socket.remoteAddress;
  console.log("New client " + client.id);

  const gm = client.gm;
  gm.addPlayer(client);
  gm.setupGame();

  ws.on("message", function message(data) {
    try {
      const messageText = data.toString();
      const content = JSON.parse(messageText);
      gm.processTurn(client.id, content);

      if (ws.readyState === ws.OPEN) {
        //ws.send("hi");
      }
    } catch (err) {
      console.error("Error processing message: " + err);
    }
  });

  ws.on("close", function close(code, reason) {
    connectionManager.removeClient(ws);
    console.log(`Client disconnected | Code: ${code} | Reason: ${reason}`);
  });

  ws.on("error", function error(err) {
    console.error("Websocket Error: " + err);
  });

  ws.on("pong", function heartbeat() {
    ws.isAlive = true;
  });

  ws.isAlive = true;
});

const interval = setInterval(function ping() {
  wss.clients.forEach(function each(ws) {
    if (ws.isAlive === false) {
      return ws.terminate();
    }
    ws.isAlive = false;
    ws.ping();
  });
}, 30000);

wss.on("close", function close() {
  clearInterval(interval);
});

server.listen(PORT, () => {
  console.log("Server running on http://localhost:" + PORT);
});
