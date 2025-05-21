import * as $json from "../gleam_json/gleam/json.mjs";
import * as $dynamic from "../gleam_stdlib/gleam/dynamic.mjs";
import * as $decode from "../gleam_stdlib/gleam/dynamic/decode.mjs";
import { Error, toList, CustomType as $CustomType } from "./gleam.mjs";

export class ChatMessage extends $CustomType {
  constructor(text, author) {
    super();
    this.text = text;
    this.author = author;
  }
}

export class RoomUpdate extends $CustomType {
  constructor(num_participants) {
    super();
    this.num_participants = num_participants;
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
      } else if (tag === "RoomUpdate") {
        return $decode.field(
          "num_participants",
          $decode.int,
          (num_participants) => {
            return $decode.success(new RoomUpdate(num_participants));
          },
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
  if (msg instanceof ChatMessage) {
    let text = msg.text;
    let author = msg.author;
    return $json.object(
      toList([
        ["$", $json.string("ChatMessage")],
        ["text", $json.string(text)],
        ["author", $json.string(author)],
      ]),
    );
  } else {
    let num_participants = msg.num_participants;
    return $json.object(
      toList([
        ["$", $json.string("RoomUpdate")],
        ["num_participants", $json.int(num_participants)],
      ]),
    );
  }
}

export function message_to_string(msg) {
  let _pipe = message_to_json(msg);
  return $json.to_string(_pipe);
}
