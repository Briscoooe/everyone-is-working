import gleam/dynamic
import gleam/dynamic/decode
import gleam/json.{type Json}
import logging

pub type Message {
  ChatMessage(text: String, author: String)
  RoomUpdate(num_participants: Int)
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
    _ -> decode.failure(ChatMessage("", ""), "Unknown Message Type")
  }
}

pub fn message_from_string(
  json_string: String,
) -> Result(Message, List(decode.DecodeError)) {
  logging.log(logging.Info, " in message from string")
  case json.parse(json_string, decode.dynamic) {
    Ok(json_value) -> {
      logging.log(logging.Info, "JJSON IS GOOD")
      let d = dynamic.from(json_value)
      decode.run(d, message_decoder())
    }
    Error(err) -> Error([decode.DecodeError("JSON", "Invalid JSON", [])])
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
  }
}

pub fn message_to_string(msg: Message) -> String {
  message_to_json(msg) |> json.to_string
}
