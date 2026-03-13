import {
  createSignal,
  onMount,
  onCleanup,
  type Component,
  For,
} from "solid-js";
import { createStore } from "solid-js/store";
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
import {
  DragDropProvider,
  DragDropSensors,
  createDraggable,
  createDroppable,
  DragOverlay,
  SortableProvider,
  createSortable,
  closestCenter,
  maybeTransformStyle,
  Id,
  DragEventHandler,
  Draggable,
  Droppable,
  CollisionDetector,
} from "@thisbeyond/solid-dnd";
import Big from "big.js";

export const ORDER_DELTA = 1000;

// Types
interface Base {
  id: Id;
  name: string;
  type: "section" | "board" | "card";
  order: string;
  x?: number;
  y?: number;
}

interface Section extends Base {
  type: "section";
}

interface Board extends Base {
  type: "board";
  section?: Id;
}

interface Card extends Base {
  type: "card";
  board?: Id;
  title: string;
}

type Entity = Section | Board | Card;

// Utility functions
const sortByOrder = (entities: Entity[]) => {
  const sorted = entities.map((item) => ({ order: new Big(item.order), item }));
  sorted.sort((a, b) => a.order.cmp(b.order));
  return sorted.map((entry) => entry.item);
};

const randomString = () => Math.random().toString(36).substring(2, 15);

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
    const tokenUrl = import.meta.env.DEV
      ? "http://localhost:8000/token"
      : "/token";
    authInfo = await fetch(tokenUrl).then((r) => r.json());
    localStorage.setItem("auth_info", JSON.stringify(authInfo));
  }
  return authInfo;
}

// Components
const DraggableCard = (props: { card: Card }) => {
  const draggable = createDraggable(props.card.id);

  return (
    <div
      use:draggable
      class="draggable-card bg-white border-2 border-gray-300 p-2 rounded shadow cursor-move"
      classList={{ "opacity-25": draggable.isActiveDraggable }}
      style={`
        position: absolute;
        left: ${props.card.x || 0}px;
        top: ${props.card.y || 0}px;
        width: 120px;
        min-height: 60px;
        z-index: 100;
      `}
    >
      <div class="text-sm font-medium">{props.card.title}</div>
      <div class="text-xs text-gray-500">{props.card.name}</div>
    </div>
  );
};

const SortableCard = (props: { card: Card }) => {
  const sortable = createSortable(props.card.id, {
    type: "card",
    board: props.card.board,
  });

  return (
    <div
      use:sortable
      class="sortable-card bg-white border border-gray-200 p-2 rounded shadow-sm mb-2"
      classList={{ "opacity-25": sortable.isActiveDraggable }}
    >
      <div class="text-sm font-medium">{props.card.title}</div>
      <div class="text-xs text-gray-500">{props.card.name}</div>
    </div>
  );
};

const BoardComponent = (props: { board: Board; cards: Card[] }) => {
  const draggable = createDraggable(props.board.id, {
    type: "board",
    section: props.board.section,
  });
  const droppable = createDroppable(props.board.id, { type: "board" });
  const sortedCardIds = () => props.cards.map((card) => card.id);

  return (
    <div
      style={`
        position: absolute;
        left: ${props.board.x || 0}px;
        top: ${props.board.y || 0}px;
        width: 200px;
        min-height: 250px;
      `}
      classList={{ "opacity-25": draggable.isActiveDraggable }}
      class="board bg-gray-50 border-2 border-gray-300 rounded-lg shadow-md"
    >
      <div
        use:draggable
        use:droppable
        class="board-header bg-blue-100 p-3 rounded-t-lg cursor-move border-b"
      >
        <div class="font-semibold text-gray-800">{props.board.name}</div>
      </div>
      <div class="board-content p-2 min-h-48 relative">
        <SortableProvider ids={sortedCardIds()}>
          <For each={props.cards}>{(card) => <SortableCard card={card} />}</For>
        </SortableProvider>
        {/* Empty drop zone at the bottom of cards */}
        <div
          use:droppable
          class="absolute bottom-0 left-0 right-0 h-12 pointer-events-auto"
          style="min-height: 48px;"
        />
      </div>
    </div>
  );
};

const SortableBoard = (props: { board: Board; cards: Card[] }) => {
  const sortable = createSortable(props.board.id, {
    type: "board",
    section: props.board.section,
  });
  const droppable = createDroppable(props.board.id, { type: "board" });
  const sortedCardIds = () => props.cards.map((card) => card.id);

  return (
    <div
      class="sortable-board bg-gray-50 border-2 border-gray-300 rounded-lg shadow-md mb-4"
      classList={{ "opacity-25": sortable.isActiveDraggable }}
      style="width: 200px; min-height: 250px;"
    >
      <div
        use:sortable
        use:droppable
        class="board-header bg-blue-100 p-3 rounded-t-lg cursor-move border-b"
      >
        <div class="font-semibold text-gray-800">{props.board.name}</div>
      </div>
      <div class="board-content p-2 min-h-48 relative">
        <SortableProvider ids={sortedCardIds()}>
          <For each={props.cards}>{(card) => <SortableCard card={card} />}</For>
        </SortableProvider>
      </div>
    </div>
  );
};

const SectionComponent = (props: {
  section: Section;
  boards: Board[];
  getCards: (boardId: Id) => Card[];
}) => {
  const draggable = createDraggable(props.section.id, { type: "section" });
  const droppable = createDroppable(props.section.id, { type: "section" });
  const sortedBoardIds = () => props.boards.map((board) => board.id);

  return (
    <div
      style={`
        position: absolute;
        left: ${props.section.x || 0}px;
        top: ${props.section.y || 0}px;
        width: 250px;
        min-height: 400px;
      `}
      classList={{ "opacity-25": draggable.isActiveDraggable }}
      class="section bg-purple-50 border-2 border-purple-300 rounded-lg shadow-lg p-4"
    >
      <div
        use:draggable
        use:droppable
        class="section-header bg-purple-200 p-3 rounded-lg cursor-move border-b mb-4"
      >
        <div class="font-bold text-purple-900 text-lg">
          {props.section.name}
        </div>
      </div>
      <div class="section-content min-h-64 relative">
        <SortableProvider ids={sortedBoardIds()}>
          <For each={props.boards}>
            {(board) => (
              <SortableBoard board={board} cards={props.getCards(board.id)} />
            )}
          </For>
        </SortableProvider>
        {/* Empty drop zone at the bottom of boards */}
        <div
          use:droppable
          class="absolute bottom-0 left-0 right-0 h-12 pointer-events-auto"
          style="min-height: 48px;"
        />
      </div>
    </div>
  );
};

const CardOverlay = (props: { card: Card }) => (
  <div class="draggable-card bg-white border-2 border-gray-300 p-2 rounded shadow">
    <div class="text-sm font-medium">{props.card.title}</div>
    <div class="text-xs text-gray-500">{props.card.name}</div>
  </div>
);

const BoardOverlay = (props: { board: Board; cards: Card[] }) => (
  <div
    class="board bg-gray-50 border-2 border-gray-300 rounded-lg shadow-md"
    style="width: 200px;"
  >
    <div class="board-header bg-blue-100 p-3 rounded-t-lg border-b">
      <div class="font-semibold text-gray-800">{props.board.name}</div>
    </div>
    <div class="board-content p-2">
      <For each={props.cards}>{(card) => <CardOverlay card={card} />}</For>
    </div>
  </div>
);

const SectionOverlay = (props: {
  section: Section;
  boards: Board[];
  getCards: (boardId: Id) => Card[];
}) => (
  <div
    class="section bg-purple-50 border-2 border-purple-300 rounded-lg shadow-lg p-4"
    style="width: 250px;"
  >
    <div class="section-header bg-purple-200 p-3 rounded-lg border-b mb-4">
      <div class="font-bold text-purple-900 text-lg">{props.section.name}</div>
    </div>
    <div class="section-content">
      <For each={props.boards}>
        {(board) => (
          <BoardOverlay board={board} cards={props.getCards(board.id)} />
        )}
      </For>
    </div>
  </div>
);

const App: Component = () => {
  // Store for entities (sections, boards and cards)
  const [entities, setEntities] = createStore<Record<Id, Entity>>({});
  let nextOrder = 0;
  let dragTransform = { x: 0, y: 0 };

  // WebSocket state
  const [connected, setConnected] = createSignal(false);
  const [socket, setSocket] = createSignal<WebSocket | null>(null);
  const [numParticipants, setNumParticipants] = createSignal<number>(0);
  const [position, setPosition] = createSignal({ x: 0, y: 0 });
  const [allCursors, setAllCursors] = createSignal<
    Array<[string, [number, number]]>
  >([]);
  const [username, setUsername] = createSignal<string>("");

  const getNextOrder = () => {
    nextOrder += ORDER_DELTA;
    return nextOrder.toString();
  };

  const addSection = (name: string, x: number, y: number) => {
    const id = crypto.randomUUID();
    setEntities(id, {
      id,
      name,
      type: "section",
      order: getNextOrder(),
      x,
      y,
    });
  };

  const addBoard = (name: string, x: number, y: number, section?: Id) => {
    const id = crypto.randomUUID();
    setEntities(id, {
      id,
      name,
      type: "board",
      order: getNextOrder(),
      x: section ? undefined : x,
      y: section ? undefined : y,
      section,
    });
  };

  const addCard = (title: string, x: number, y: number, board?: Id) => {
    const id = crypto.randomUUID();
    setEntities(id, {
      id,
      name: randomString(),
      title,
      type: "card",
      order: getNextOrder(),
      x: board ? undefined : x,
      y: board ? undefined : y,
      board,
    });
  };

  // Get sections, boards and cards
  const sections = () =>
    sortByOrder(
      Object.values(entities).filter((item) => item.type === "section"),
    ) as Section[];

  const sectionIds = () => sections().map((section) => section.id);

  const boards = () =>
    sortByOrder(
      Object.values(entities).filter((item) => item.type === "board"),
    ) as Board[];

  const boardIds = () => boards().map((board) => board.id);

  const freeBoards = () =>
    Object.values(entities).filter(
      (entity) => entity.type === "board" && !entity.section,
    ) as Board[];

  const sectionBoards = (sectionId: Id) =>
    sortByOrder(
      Object.values(entities).filter(
        (entity) => entity.type === "board" && entity.section === sectionId,
      ),
    ) as Board[];

  const sectionBoardIds = (sectionId: Id) =>
    sectionBoards(sectionId).map((board) => board.id);

  const sectionBoardOrders = (sectionId: Id) =>
    sectionBoards(sectionId).map((board) => board.order);

  const freeCards = () =>
    Object.values(entities).filter(
      (entity) => entity.type === "card" && !entity.board,
    ) as Card[];

  const boardCards = (boardId: Id) =>
    sortByOrder(
      Object.values(entities).filter(
        (entity) => entity.type === "card" && entity.board === boardId,
      ),
    ) as Card[];

  const boardCardIds = (boardId: Id) =>
    boardCards(boardId).map((card) => card.id);

  const boardCardOrders = (boardId: Id) =>
    boardCards(boardId).map((card) => card.order);

  const isSortableSection = (sortable: Draggable | Droppable) =>
    sortable.data?.type === "section";

  const isSortableBoard = (sortable: Draggable | Droppable) =>
    sortable.data?.type === "board";

  const isDraggableCard = (draggable: Draggable) =>
    draggable.data?.type === "card" || !draggable.data?.type;

  const isSortableCard = (draggable: Draggable) =>
    draggable.data?.type === "card" && draggable.data?.board;

  // Distance calculation helper
  const getDistance = (
    point1: { x: number; y: number },
    point2: { x: number; y: number },
  ) => {
    const dx = point1.x - point2.x;
    const dy = point1.y - point2.y;
    return Math.sqrt(dx * dx + dy * dy);
  };

  // Collision detection
  const closestEntity: CollisionDetector = (draggable, droppables, context) => {
    // If dragging a section, don't snap to anything (allow free movement)
    if (isSortableSection(draggable)) {
      return null;
    }

    // If dragging a board, check for section snapping
    if (isSortableBoard(draggable)) {
      const closestSection = closestCenter(
        draggable,
        droppables.filter((droppable) => isSortableSection(droppable)),
        context,
      );

      if (closestSection) {
        const draggableCenter = draggable.transformed.center;
        const sectionCenter = closestSection.transformed.center;
        const distance = getDistance(draggableCenter, sectionCenter);

        const snapThreshold = 200;
        if (distance > snapThreshold) {
          return null;
        }

        const sectionBoards = droppables.filter(
          (droppable) =>
            isSortableBoard(droppable) &&
            droppable.data?.section === closestSection.id,
        );

        if (sectionBoards.length === 0) {
          return closestSection;
        }

        const closestBoard = closestCenter(draggable, sectionBoards, context);

        if (!closestBoard) {
          return closestSection;
        }

        const draggableSectionId = draggable.data?.section;
        const changingSection = draggableSectionId !== closestSection.id;

        // If changing sections, check if we should drop at the end
        if (changingSection) {
          const belowLastBoard =
            sectionBoardIds(closestSection.id).at(-1) === closestBoard.id &&
            draggable.transformed.center.y > closestBoard.transformed.center.y;

          if (belowLastBoard) return closestSection;
        }

        // For reordering within the same section, always return the closest board
        // This allows both top-to-bottom and bottom-to-top reordering
        return closestBoard;
      }
    }

    // If dragging a card, check for board snapping
    if (isDraggableCard(draggable) || isSortableCard(draggable)) {
      const closestBoard = closestCenter(
        draggable,
        droppables.filter((droppable) => isSortableBoard(droppable)),
        context,
      );

      if (closestBoard) {
        const draggableCenter = draggable.transformed.center;
        const boardCenter = closestBoard.transformed.center;
        const distance = getDistance(draggableCenter, boardCenter);

        const snapThreshold = 150;
        if (distance > snapThreshold) {
          return null;
        }

        const closestCard = closestCenter(
          draggable,
          droppables.filter(
            (droppable) =>
              !isSortableBoard(droppable) &&
              droppable.data?.board === closestBoard.id,
          ),
          context,
        );

        if (!closestCard) {
          return closestBoard;
        }

        const draggableBoardId = draggable.data?.board;
        const changingBoard = draggableBoardId !== closestBoard.id;
        if (changingBoard) {
          const belowLastCard =
            boardCardIds(closestBoard.id).at(-1) === closestCard.id &&
            draggable.transformed.center.y > closestCard.transformed.center.y;

          if (belowLastCard) return closestBoard;
        }

        return closestCard;
      }
    }

    return null;
  };

  // Move function for sortable items
  const move = (
    draggable: Draggable,
    droppable: Droppable,
    onlyWhenChangingBoard = true,
  ) => {
    if (!draggable || !droppable) return;

    const draggableIsSection = isSortableSection(draggable);
    const draggableIsBoard = isSortableBoard(draggable);
    const droppableIsSection = isSortableSection(droppable);
    const droppableIsBoard = isSortableBoard(droppable);

    const draggableSectionId = draggableIsSection
      ? draggable.id
      : draggable.data.section;

    const draggableBoardId = draggableIsBoard
      ? draggable.id
      : draggable.data.board;

    const droppableSectionId = droppableIsSection
      ? droppable.id
      : droppable.data.section;

    const droppableBoardId = droppableIsBoard
      ? droppable.id
      : droppable.data.board;

    if (
      onlyWhenChangingBoard &&
      ((draggableIsBoard && draggableSectionId === droppableSectionId) ||
        (!draggableIsBoard && draggableBoardId === droppableBoardId))
    ) {
      return;
    }

    let ids, orders, order;

    if (draggableIsSection) {
      ids = sectionIds();
      orders = sections().map((section) => section.order);
    } else if (draggableIsBoard) {
      ids = sectionBoardIds(droppableSectionId);
      orders = sectionBoardOrders(droppableSectionId);
    } else {
      ids = boardCardIds(droppableBoardId);
      orders = boardCardOrders(droppableBoardId);
    }

    if (droppableIsSection && draggableIsBoard) {
      order = new Big(orders.at(-1) ?? -ORDER_DELTA).plus(ORDER_DELTA).round();
    } else if (droppableIsBoard && !draggableIsBoard) {
      order = new Big(orders.at(-1) ?? -ORDER_DELTA).plus(ORDER_DELTA).round();
    } else {
      const draggableIndex = ids.indexOf(draggable.id);
      const droppableIndex = ids.indexOf(droppable.id);
      if (draggableIndex !== droppableIndex) {
        let orderAfter, orderBefore;

        // Check if we're dragging from above or below the drop target
        const draggingFromBelow = draggableIndex > droppableIndex;

        if (draggableIndex === -1 || draggingFromBelow) {
          // Insert before the drop target
          orderBefore = new Big(orders[droppableIndex]);
          orderAfter = new Big(
            orders[droppableIndex - 1] ?? orderBefore.minus(ORDER_DELTA * 2),
          );
        } else {
          // Insert after the drop target
          orderAfter = new Big(orders[droppableIndex]);
          orderBefore = new Big(
            orders[droppableIndex + 1] ?? orderAfter.plus(ORDER_DELTA * 2),
          );
        }

        if (orderAfter !== undefined && orderBefore !== undefined) {
          order = orderAfter.plus(orderBefore).div(2.0);
          const rounded = order.round();
          if (rounded.gt(orderAfter) && rounded.lt(orderBefore)) {
            order = rounded;
          }
        }
      }
    }

    if (order !== undefined) {
      if (draggableIsBoard) {
        setEntities(draggable.id, (entity) => ({
          ...entity,
          order: order.toString(),
          section: droppableSectionId,
          x: undefined,
          y: undefined,
        }));
      } else {
        setEntities(draggable.id, (entity) => ({
          ...entity,
          order: order.toString(),
          board: droppableBoardId,
          x: undefined,
          y: undefined,
        }));
      }
    }
  };

  // Drag handlers
  const onDragMove: DragEventHandler = ({ overlay }) => {
    if (overlay) {
      dragTransform = { ...overlay.transform };
    }
  };

  const onDragOver: DragEventHandler = ({ draggable, droppable }) => {
    if (draggable.data && droppable && droppable.data) {
      // For boards within sections, allow reordering even when staying in same section
      const draggableIsBoard = isSortableBoard(draggable);
      const droppableIsBoard = isSortableBoard(droppable);
      const sameSection =
        draggableIsBoard &&
        droppableIsBoard &&
        draggable.data?.section === droppable.data?.section;

      move(draggable, droppable, !sameSection);
    }
  };

  const onDragEnd: DragEventHandler = ({ draggable, droppable }) => {
    const entity = entities[draggable.id];

    if (droppable && droppable.data) {
      move(draggable, droppable, false);
    } else if (
      entity &&
      ((entity.type === "card" && !entity.board) ||
        (entity.type === "board" && !entity.section) ||
        entity.type === "section")
    ) {
      const node = draggable.node;
      let newX, newY;

      if (entity.type === "board" || entity.type === "section") {
        // For boards and sections, use the current position plus the drag offset
        const currentX = entity.x || 0;
        const currentY = entity.y || 0;
        newX = currentX + dragTransform.x;
        newY = currentY + dragTransform.y;
      } else {
        // For cards, use the original calculation
        newX = node.offsetLeft + dragTransform.x;
        newY = node.offsetTop + dragTransform.y;
      }

      setEntities(draggable.id, (entity) => ({
        ...entity,
        x: newX,
        y: newY,
      }));
    }

    dragTransform = { x: 0, y: 0 };
  };

  // WebSocket functions
  const handleMouseMove = (event: MouseEvent) => {
    setPosition({ x: event.clientX, y: event.clientY });
    const currentSocket = socket();
    if (currentSocket && currentSocket.readyState <= 1) {
      const chatMessage = new MouseMovement(
        event.clientX,
        event.clientY,
        username(),
      );
      const encoded = message_to_string(chatMessage);
      currentSocket.send(encoded);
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
    <DragDropProvider
      onDragMove={onDragMove}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      collisionDetector={closestEntity}
    >
      <DragDropSensors />
      <div class="flex flex-col gap-4 items-center relative min-h-screen">
        <div class="fixed top-4 left-4 z-50 bg-white p-4 rounded shadow-lg border">
          <h1 class="text-2xl font-bold mb-2">
            Room size: {numParticipants()}
          </h1>
          <div class="space-y-2">
            <div class="text-sm">
              Mouse X: {position().x}, Y: {position().y}
            </div>
            <button
              class="bg-yellow-300 border-2 p-2 rounded mr-2"
              onClick={() =>
                addCard(randomString(), position().x, position().y)
              }
            >
              Add Free Card
            </button>
            <button
              class="bg-purple-300 border-2 p-2 rounded"
              onClick={() =>
                addBoard(
                  `Board ${boards().length + 1}`,
                  position().x,
                  position().y,
                )
              }
            >
              Add Board
            </button>
            <button
              class="bg-pink-300 border-2 p-2 rounded"
              onClick={() =>
                addSection(
                  `Section ${sections().length + 1}`,
                  position().x,
                  position().y,
                )
              }
            >
              Add Section
            </button>

            <div class="text-sm">
              Cards:{" "}
              {Object.values(entities).filter((e) => e.type === "card").length}
            </div>
            <div class="text-sm">Boards: {boards().length}</div>
            <div class="text-sm">Sections: {sections().length}</div>

            <div class="text-sm font-medium">{username()}</div>
            <button
              class="bg-green-200 p-2 border-2 rounded block w-full"
              onClick={() => sendMessage("Heartbeat")}
            >
              Send Heartbeat
            </button>
            <button
              class="bg-blue-200 p-2 border-2 rounded block w-full"
              onClick={connect}
            >
              Connect
            </button>
            <div class="text-sm">
              Connection:{" "}
              {connected() ? (
                <span class="text-green-500">connected</span>
              ) : (
                <span class="text-red-500">disconnected</span>
              )}
            </div>
          </div>
        </div>

        <div
          class="w-full h-full relative"
          style="min-height: 100vh; padding-top: 200px;"
        >
          {/* Cursor indicators */}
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

          {/* Sections */}
          <For each={sections()}>
            {(section) => (
              <SectionComponent
                section={section}
                boards={sectionBoards(section.id)}
                getCards={boardCards}
              />
            )}
          </For>

          {/* Free-floating boards */}
          <For each={freeBoards()}>
            {(board) => (
              <BoardComponent board={board} cards={boardCards(board.id)} />
            )}
          </For>

          {/* Free-floating cards */}
          <For each={freeCards()}>
            {(card) => <DraggableCard card={card} />}
          </For>
        </div>

        <DragOverlay>
          {(draggable) => {
            const entity = entities[draggable.id];
            return entity ? (
              entity.type === "section" ? (
                <SectionOverlay
                  section={entity as Section}
                  boards={sectionBoards(entity.id)}
                  getCards={boardCards}
                />
              ) : entity.type === "board" ? (
                <BoardOverlay
                  board={entity as Board}
                  cards={boardCards(entity.id)}
                />
              ) : (
                <CardOverlay card={entity as Card} />
              )
            ) : null;
          }}
        </DragOverlay>
      </div>
    </DragDropProvider>
  );
};

export default App;
