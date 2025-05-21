import { createSignal, onMount, onCleanup, type Component } from "solid-js";
import {
  message_to_string,
  message_from_string,
  ChatMessage,
  MouseMovement,
  AllCursors,
  Message,
  RoomUpdate,
} from "./generated/shared/shared.mjs";

// Recursive function to walk a Gleam dict's hamt JSON structure
function flattenGleamDict(hamt) {
  if (!hamt) return {};

  // Leaf node (type 0)
  if (hamt.type === 0) {
    return { [hamt.k]: hamt.v };
  }
  // Branch node (type 2)
  if (hamt.type === 2 && Array.isArray(hamt.array)) {
    return hamt.array.reduce((acc, node) => {
      Object.assign(acc, flattenGleamDict(node));
      return acc;
    }, {});
  }
  // Shouldn't reach here
  return {};
}

const username = crypto.randomUUID();
const App: Component = () => {
  const [connected, setConnected] = createSignal(false);
  const [input, setInput] = createSignal("hello");
  const [socket, setSocket] = createSignal<WebSocket | null>(null);
  const [received, setReceived] = createSignal<any[]>([]);
  const [numParticipants, setNumParticipants] = createSignal<number>(0);
  const [position, setPosition] = createSignal({ x: 0, y: 0 });
  const [allCursors, setAllCursors] = createSignal<
    Record<string, [number, number]>
  >({});

  const handleMouseMove = (event: MouseEvent) => {
    const currentSocket = socket();
    if (currentSocket && currentSocket.readyState <= 1) {
      const chatMessage = new MouseMovement(
        event.clientX,
        event.clientY,
        username,
      );
      const encoded = message_to_string(chatMessage);
      currentSocket.send(encoded);

      setPosition({ x: event.clientX, y: event.clientY });
    }
  };

  onMount(() => {
    window.addEventListener("mousemove", handleMouseMove);

    onCleanup(() => {
      window.removeEventListener("mousemove", handleMouseMove);
    });
  });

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
    const result = message_from_string(event.data);
    const parsedMessage = result["0"];
    if (parsedMessage instanceof AllCursors) {
      console.log("parsedMessage.cursors", parsedMessage.cursors);
      const flat = flattenGleamDict(parsedMessage.cursors.root);
      console.log("flat", flat);
      setAllCursors(flat);
    } else if (parsedMessage instanceof RoomUpdate) {
      setNumParticipants(parsedMessage.num_participants);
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
      const chatMessage = new ChatMessage(message, username);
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
      <h1>Mouse Position</h1>
      <p>
        X: {position().x}, Y: {position().y}
      </p>

      <header class="text-2xl">{username}</header>
      <button onClick={() => setInput("world")}>update</button>
      <button onClick={() => sendMessage("Heartbeat")}>Send Heartbeat</button>
      <button onClick={connect}>connect</button>
      <div>Connection status: {connected() ? "Connected" : "Disconnected"}</div>
      {received().map((r) => (
        <div>{r.text}</div>
      ))}
      {Object.entries(allCursors()).map(([user, [x, y]]) => (
        <div
          style={`
            position: absolute;
            left: ${x}px;
            top: ${y}px;
            pointer-events: none;
            color: ${user === username ? "blue" : "red"};
            z-index: 1000;
          `}
        >
          <span>
            {user === username ? "👤" : "🖱️"} {user}
          </span>
        </div>
      ))}
    </div>
  );
};

export default App;
