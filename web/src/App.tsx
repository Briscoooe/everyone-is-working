import { createSignal, onMount, onCleanup, type Component } from "solid-js";
import {
  message_to_string,
  message_from_string,
  ChatMessage,
  MouseMovement,
  AllCursors,
  Message,
  RoomUpdate,
  AuthenticationAttempt,
} from "./generated/shared/shared.mjs";

// Recursive function to walk a Gleam dict's hamt JSON structure
function gleamListToArray(list: any[]) {
  const arr = [];
  let node = list;
  while (node && node.head !== undefined) {
    arr.push(node.head);
    node = node.tail;
  }
  return arr;
}

async function ensureAuthInfo() {
  let authInfo = JSON.parse(localStorage.getItem("auth_info") || "null");
  if (!authInfo) {
    authInfo = await fetch("http://localhost:8000/token").then((r) => r.json());
    localStorage.setItem("auth_info", JSON.stringify(authInfo));
  }
  return authInfo;
}

const App: Component = () => {
  const [connected, setConnected] = createSignal(false);
  const [input, setInput] = createSignal("hello");
  const [socket, setSocket] = createSignal<WebSocket | null>(null);
  const [received, setReceived] = createSignal<any[]>([]);
  const [numParticipants, setNumParticipants] = createSignal<number>(0);
  const [position, setPosition] = createSignal({ x: 0, y: 0 });
  const [allCursors, setAllCursors] = createSignal<
    Array<[string, [number, number]]>
  >([]);
  const [username, setUsername] = createSignal<string>("");

  const handleMouseMove = (event: MouseEvent) => {
    const currentSocket = socket();
    if (currentSocket && currentSocket.readyState <= 1) {
      const chatMessage = new MouseMovement(
        event.clientX,
        event.clientY,
        username(),
      );
      const encoded = message_to_string(chatMessage);
      currentSocket.send(encoded);

      setPosition({ x: event.clientX, y: event.clientY });
    }
  };

  function terminateSocket(socket: WebSocket) {
    socket.close();
    socket.removeEventListener("open", () => {
      setConnected(false);
    });
    socket.removeEventListener("close", onSocketClose);
    socket.removeEventListener("message", onMessage);
    socket.removeEventListener("close", reconnect);
    socket.removeEventListener("error", reconnect);
  }

  function connect() {
    const url = import.meta.env.DEV
      ? "ws://127.0.0.1:8000/ws"
      : `wss://${window.location.host}/ws`;
    const newSocket = new WebSocket(url);
    newSocket.addEventListener("open", () => {
      setConnected(true);
      ensureAuthInfo().then((authInfo) => {
        console.log("sending");
        const authMsg = new AuthenticationAttempt(
          authInfo.user_id,
          authInfo.expiry,
          authInfo.token,
        );
        setUsername(authInfo.user_id);
        const encoded = message_to_string(authMsg);
        newSocket.send(encoded);
      });
    });
    newSocket.addEventListener("close", onSocketClose);
    newSocket.addEventListener("message", onMessage);
    newSocket.addEventListener("close", reconnect);
    newSocket.addEventListener("error", reconnect);
    setSocket(newSocket);
    return newSocket;
  }

  const onSocketClose = () => setConnected(false);
  const onMessage = (event: MessageEvent) => {
    const result = message_from_string(event.data);
    const parsedMessage = result["0"];
    if (parsedMessage instanceof AllCursors) {
      const asArray = gleamListToArray(parsedMessage.cursors);
      setAllCursors(asArray);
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
      const chatMessage = new ChatMessage(message, username());
      const encoded = message_to_string(chatMessage);
      currentSocket.send(encoded);
    }
  };

  onMount(() => {
    window.addEventListener("mousemove", handleMouseMove);

    const beforeUnloadHandler = (event: BeforeUnloadEvent) => {
      const currentSocket = socket();
      if (currentSocket && currentSocket.readyState === WebSocket.OPEN) {
        currentSocket.close(1000, "Page unload");
      }
    };
    window.addEventListener("beforeunload", beforeUnloadHandler);

    connect();

    onCleanup(() => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("beforeunload", beforeUnloadHandler);
      const currentSocket = socket();
      if (currentSocket) {
        terminateSocket(currentSocket);
      }
    });
  });

  return (
    <div class="flex flex-col gap-4 items-center">
      <h1 class="text-4xl font-bold">{numParticipants()}</h1>
      <h1>Mouse Position</h1>
      <p>
        X: {position().x}, Y: {position().y}
      </p>

      <header class="text-2xl">{username()}</header>
      <button onClick={() => setInput("world")}>update</button>
      <button onClick={() => sendMessage("Heartbeat")}>Send Heartbeat</button>
      <button onClick={connect}>connect</button>
      <div>Connection status: {connected() ? "Connected" : "Disconnected"}</div>
      {received().map((r) => (
        <div>{r.text}</div>
      ))}
      {allCursors().map(([user, [x, y]]) => (
        <div
          style={`
            position: absolute;
            left: ${x}px;
            top: ${y}px;
            pointer-events: none;
            color: ${user === username() ? "blue" : "red"};
            z-index: 1000;
          `}
        >
          <span>
            {user === username() ? "👤" : "🖱️"} {user}
          </span>
        </div>
      ))}
    </div>
  );
};
export default App;
