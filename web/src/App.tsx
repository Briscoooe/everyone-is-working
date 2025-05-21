import { createSignal, onMount, onCleanup, type Component } from "solid-js";
import { message_to_string, ChatMessage } from "./generated/shared/shared";
const App: Component = () => {
  const [connected, setConnected] = createSignal(false);
  const [input, setInput] = createSignal("hello");
  const [socket, setSocket] = createSignal<WebSocket | null>(null);
  const [received, setReceived] = createSignal<any[]>([]);
  const [numParticipants, setNumParticipants] = createSignal<number>(0);

  function terminateSocket(socket: WebSocket) {
    socket.close();
    socket.removeEventListener("open", onSocketOpen);
    socket.removeEventListener("close", onSocketClose);
    socket.removeEventListener("message", onMessage);
    socket.removeEventListener("close", reconnect);
    socket.removeEventListener("error", reconnect);
  }

  function connect() {
    const url = import.meta.env.DEV
      ? "ws://127.0.0.1:8000/ws" // force 3000 to enable access from vite dev server
      : `wss://${window.location.host}/ws`;
    const newSocket = new WebSocket(url);
    newSocket.addEventListener("open", onSocketOpen);
    newSocket.addEventListener("close", onSocketClose);
    newSocket.addEventListener("message", onMessage);
    newSocket.addEventListener("close", reconnect);
    newSocket.addEventListener("error", reconnect);
    setSocket(newSocket);
    return newSocket;
  }

  const onSocketOpen = () => setConnected(true);
  const onSocketClose = () => setConnected(false);
  const onMessage = (event: MessageEvent) => {
    console.log("Message received:", event.data);
    const parsed = JSON.parse(event.data);
    if (parsed["$"] === "RoomUpdate") {
      setNumParticipants(parsed.num_participants);
    }
    if (parsed["$"] === "ChatMessage") {
      setReceived([
        ...received(),
        {
          text: parsed.text,
          author: parsed.author,
        },
      ]);
    }
  };

  const reconnect = () => {
    console.log("Reconnecting...");
    const currentSocket = socket();
    if (currentSocket) {
      terminateSocket(currentSocket);
    }
    connect();
  };

  const sendMessage = (message: string) => {
    const currentSocket = socket();
    if (currentSocket && currentSocket.readyState <= 1) {
      const chatMessage = new ChatMessage(message, "Brian");
      const encoded = message_to_string(chatMessage);
      currentSocket.send(encoded);
    }
  };

  onMount(() => {
    connect();
  });

  onCleanup(() => {
    const currentSocket = socket();
    if (currentSocket) {
      terminateSocket(currentSocket);
    }
  });

  return (
    <div class="flex flex-col gap-4 items-center">
      <h1 class="text-4xl font-bold">{numParticipants()}</h1>
      <header class="text-2xl">{input()}</header>
      <button onClick={() => setInput("world")}>update</button>
      <button onClick={() => sendMessage("Heartbeat")}>Send Heartbeat</button>
      <button onClick={connect}>connect</button>
      <div>Connection status: {connected() ? "Connected" : "Disconnected"}</div>
      {received().map((r) => (
        <div>{r.text}</div>
      ))}
    </div>
  );
};

export default App;
