import gleam/dynamic
import gleam/dynamic/decode
import gleam/json.{type Json}
import gleam/list

pub type Message {
  AuthenticationAttempt(user_id: String, expiry: Int, token: String)
  ChatMessage(text: String, author: String)
  MouseMovement(x: Int, y: Int, author: String)
  RoomUpdate(num_participants: Int)
  AllCursors(cursors: List(#(String, #(Int, Int))))
}

fn message_decoder() -> decode.Decoder(Message) {
  use tag <- decode.field("$", decode.string)
  case tag {
    "ChatMessage" -> {
      use text <- decode.field("text", decode.string)
      use author <- decode.field("author", decode.string)
      decode.success(ChatMessage(text, author))
    }
    "AuthenticationAttempt" -> {
      use user_id <- decode.field("user_id", decode.string)
      use expiry <- decode.field("expiry", decode.int)
      use token <- decode.field("token", decode.string)
      decode.success(AuthenticationAttempt(user_id, expiry, token))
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
        decode.list(
          decode.list(decode.dynamic)
          |> decode.then(fn(entry) {
            case entry {
              [username_dyn, pos_dyn] ->
                case decode.run(username_dyn, decode.string) {
                  Ok(username) ->
                    case decode.run(pos_dyn, decode.list(decode.int)) {
                      Ok([x, y]) -> decode.success(#(username, #(x, y)))
                      _ ->
                        decode.failure(
                          #("", #(0, 0)),
                          "Expected two ints for cursor position",
                        )
                    }
                  _ ->
                    decode.failure(#("", #(0, 0)), "Expected string username")
                }
              _ ->
                decode.failure(
                  #("", #(0, 0)),
                  "Expected [username, [x, y]] tuple",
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
    AuthenticationAttempt(user_id, expiry, token) ->
      json.object([
        #("$", json.string("AuthenticationAttempt")),
        #("user_id", json.string(user_id)),
        #("expiry", json.int(expiry)),
        #("token", json.string(token)),
      ])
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
        #(
          "cursors",
          json.array(
            from: list.map(cursors, fn(pair) {
              let #(user, #(x, y)) = pair
              json.array(
                from: [
                  json.string(user),
                  json.array(from: [x, y], of: json.int),
                ],
                of: fn(x) { x },
              )
            }),
            of: fn(x) { x },
          ),
        ),
      ])
  }
}

pub fn message_to_string(msg: Message) -> String {
  message_to_json(msg) |> json.to_string
}
