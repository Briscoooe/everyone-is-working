import gleam/dict
import gleam/dynamic
import gleam/dynamic/decode
import gleam/json.{type Json}
import gleam/list

pub type Message {
  ChatMessage(text: String, author: String)
  MouseMovement(x: Int, y: Int, author: String)
  RoomUpdate(num_participants: Int)
  AllCursors(cursors: dict.Dict(String, #(Int, Int)))
}

fn message_decoder() -> decode.Decoder(Message) {
  use tag <- decode.field("$", decode.string)
  case tag {
    "ChatMessage" -> {
      use text <- decode.field("text", decode.string)
      use author <- decode.field("author", decode.string)
      decode.success(ChatMessage(text, author))
    }
    "RoomUpdate" -> {
      use num_participants <- decode.field("num_participants", decode.int)
      decode.success(RoomUpdate(num_participants))
    }
    "MouseMovement" -> {
      use x <- decode.field("x", decode.int)
      use y <- decode.field("y", decode.int)
      use author <- decode.field("author", decode.string)
      decode.success(MouseMovement(x, y, author))
    }
    "AllCursors" -> {
      use cursors <- decode.field(
        "cursors",
        decode.dict(
          decode.string,
          decode.list(decode.int)
            |> decode.then(fn(items) {
              case items {
                [x, y] -> decode.success(#(x, y))
                _ ->
                  decode.failure(
                    #(0, 0),
                    "Expected two-element list for cursor position",
                  )
              }
            }),
        ),
      )
      decode.success(AllCursors(cursors))
    }

    _ -> decode.failure(ChatMessage("", ""), "Unknown Message Type")
  }
}

pub fn message_from_string(
  json_string: String,
) -> Result(Message, List(decode.DecodeError)) {
  case json.parse(json_string, decode.dynamic) {
    Ok(json_value) -> {
      let d = dynamic.from(json_value)
      decode.run(d, message_decoder())
    }
    Error(_err) -> Error([decode.DecodeError("JSON", "Invalid JSON", [])])
  }
}

pub fn message_to_json(msg: Message) -> Json {
  case msg {
    ChatMessage(text, author) ->
      json.object([
        #("$", json.string("ChatMessage")),
        #("text", json.string(text)),
        #("author", json.string(author)),
      ])
    RoomUpdate(num_participants) ->
      json.object([
        #("$", json.string("RoomUpdate")),
        #("num_participants", json.int(num_participants)),
      ])
    MouseMovement(x, y, author) ->
      json.object([
        #("$", json.string("MouseMovement")),
        #("x", json.int(x)),
        #("y", json.int(y)),
        #("author", json.string(author)),
      ])
    AllCursors(cursors) ->
      json.object([
        #("$", json.string("AllCursors")),
        #("cursors", dict_to_json(cursors)),
      ])
  }
}

fn dict_to_json(cursors: dict.Dict(String, #(Int, Int))) -> Json {
  dict.to_list(cursors)
  |> list.map(fn(pair) {
    let #(k, #(x, y)) = pair
    #(k, json.array([x, y], of: json.int))
  })
  |> json.object
}

pub fn message_to_string(msg: Message) -> String {
  message_to_json(msg) |> json.to_string
}
