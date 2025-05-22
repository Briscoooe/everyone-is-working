import * as $json from "../gleam_json/gleam/json.mjs";
import * as $dynamic from "../gleam_stdlib/gleam/dynamic.mjs";
import * as $decode from "../gleam_stdlib/gleam/dynamic/decode.mjs";
import * as $list from "../gleam_stdlib/gleam/list.mjs";
import { Error, toList, CustomType as $CustomType } from "./gleam.mjs";

export class AuthenticationAttempt extends $CustomType {
  constructor(user_id, expiry, token) {
    super();
    this.user_id = user_id;
    this.expiry = expiry;
    this.token = token;
  }
}

export class ChatMessage extends $CustomType {
  constructor(text, author) {
    super();
    this.text = text;
    this.author = author;
  }
}

export class MouseMovement extends $CustomType {
  constructor(x, y, author) {
    super();
    this.x = x;
    this.y = y;
    this.author = author;
  }
}

export class RoomUpdate extends $CustomType {
  constructor(num_participants) {
    super();
    this.num_participants = num_participants;
  }
}

export class AllCursors extends $CustomType {
  constructor(cursors) {
    super();
    this.cursors = cursors;
  }
}

function message_decoder() {
  return $decode.field(
    "$",
    $decode.string,
    (tag) => {
      if (tag === "ChatMessage") {
        return $decode.field(
          "text",
          $decode.string,
          (text) => {
            return $decode.field(
              "author",
              $decode.string,
              (author) => {
                return $decode.success(new ChatMessage(text, author));
              },
            );
          },
        );
      } else if (tag === "AuthenticationAttempt") {
        return $decode.field(
          "user_id",
          $decode.string,
          (user_id) => {
            return $decode.field(
              "expiry",
              $decode.int,
              (expiry) => {
                return $decode.field(
                  "token",
                  $decode.string,
                  (token) => {
                    return $decode.success(
                      new AuthenticationAttempt(user_id, expiry, token),
                    );
                  },
                );
              },
            );
          },
        );
      } else if (tag === "RoomUpdate") {
        return $decode.field(
          "num_participants",
          $decode.int,
          (num_participants) => {
            return $decode.success(new RoomUpdate(num_participants));
          },
        );
      } else if (tag === "MouseMovement") {
        return $decode.field(
          "x",
          $decode.int,
          (x) => {
            return $decode.field(
              "y",
              $decode.int,
              (y) => {
                return $decode.field(
                  "author",
                  $decode.string,
                  (author) => {
                    return $decode.success(new MouseMovement(x, y, author));
                  },
                );
              },
            );
          },
        );
      } else if (tag === "AllCursors") {
        return $decode.field(
          "cursors",
          $decode.list(
            (() => {
              let _pipe = $decode.list($decode.dynamic);
              return $decode.then$(
                _pipe,
                (entry) => {
                  if (entry.hasLength(2)) {
                    let username_dyn = entry.head;
                    let pos_dyn = entry.tail.head;
                    let $ = $decode.run(username_dyn, $decode.string);
                    if ($.isOk()) {
                      let username = $[0];
                      let $1 = $decode.run(pos_dyn, $decode.list($decode.int));
                      if ($1.isOk() && $1[0].hasLength(2)) {
                        let x = $1[0].head;
                        let y = $1[0].tail.head;
                        return $decode.success([username, [x, y]]);
                      } else {
                        return $decode.failure(
                          ["", [0, 0]],
                          "Expected two ints for cursor position",
                        );
                      }
                    } else {
                      return $decode.failure(
                        ["", [0, 0]],
                        "Expected string username",
                      );
                    }
                  } else {
                    return $decode.failure(
                      ["", [0, 0]],
                      "Expected [username, [x, y]] tuple",
                    );
                  }
                },
              );
            })(),
          ),
          (cursors) => { return $decode.success(new AllCursors(cursors)); },
        );
      } else {
        return $decode.failure(new ChatMessage("", ""), "Unknown Message Type");
      }
    },
  );
}

export function message_from_string(json_string) {
  let $ = $json.parse(json_string, $decode.dynamic);
  if ($.isOk()) {
    let json_value = $[0];
    let d = $dynamic.from(json_value);
    return $decode.run(d, message_decoder());
  } else {
    return new Error(
      toList([new $decode.DecodeError("JSON", "Invalid JSON", toList([]))]),
    );
  }
}

export function message_to_json(msg) {
  if (msg instanceof AuthenticationAttempt) {
    let user_id = msg.user_id;
    let expiry = msg.expiry;
    let token = msg.token;
    return $json.object(
      toList([
        ["$", $json.string("AuthenticationAttempt")],
        ["user_id", $json.string(user_id)],
        ["expiry", $json.int(expiry)],
        ["token", $json.string(token)],
      ]),
    );
  } else if (msg instanceof ChatMessage) {
    let text = msg.text;
    let author = msg.author;
    return $json.object(
      toList([
        ["$", $json.string("ChatMessage")],
        ["text", $json.string(text)],
        ["author", $json.string(author)],
      ]),
    );
  } else if (msg instanceof RoomUpdate) {
    let num_participants = msg.num_participants;
    return $json.object(
      toList([
        ["$", $json.string("RoomUpdate")],
        ["num_participants", $json.int(num_participants)],
      ]),
    );
  } else if (msg instanceof MouseMovement) {
    let x = msg.x;
    let y = msg.y;
    let author = msg.author;
    return $json.object(
      toList([
        ["$", $json.string("MouseMovement")],
        ["x", $json.int(x)],
        ["y", $json.int(y)],
        ["author", $json.string(author)],
      ]),
    );
  } else {
    let cursors = msg.cursors;
    return $json.object(
      toList([
        ["$", $json.string("AllCursors")],
        [
          "cursors",
          $json.array(
            $list.map(
              cursors,
              (pair) => {
                let user = pair[0];
                let x = pair[1][0];
                let y = pair[1][1];
                return $json.array(
                  toList([
                    $json.string(user),
                    $json.array(toList([x, y]), $json.int),
                  ]),
                  (x) => { return x; },
                );
              },
            ),
            (x) => { return x; },
          ),
        ],
      ]),
    );
  }
}

export function message_to_string(msg) {
  let _pipe = message_to_json(msg);
  return $json.to_string(_pipe);
}
