import gleam/dynamic.{type DecodeError, type Dynamic, DecodeError}
import gleam/erlang/process.{type Subject, Normal}
import gleam/function
import gleam/http/request.{type Request}
import gleam/http/response.{type Response}
import gleam/json.{type Json}
import gleam/option.{type Option, None, Some}
import gleam/otp/actor.{type Next, Stop}
import logging
import mist.{
  type Connection, type ResponseData, type WebsocketConnection,
  type WebsocketMessage, Custom, Text,
}

type Message {
  ChatMessage(text: String, author: String)
  RoomUpdate(num_participants: Int)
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

fn decoder(dynamic: Dynamic) -> Result(Message, List(DecodeError)) {
  use tag <- result.then(dynamic.field("$", dynamic.string)(dynamic))
  let decoder = case tag {
    "ChatMessage" ->
      dynamic.decode2(
        ChatMessage,
        dynamic.field("text", dynamic.string),
        dynamic.field("author", dynamic.string),
      )
    "RoomUpdate" ->
      dynamic.decode1(
        RoomUpdate,
        dynamic.field("num_participants", dynamic.int),
      )

    _ -> fn(_) { Error([DecodeError("Message", tag, ["$"])]) }
  }

  decoder(dynamic)
}

fn message_to_string(msg: Message) -> String {
  message_to_json(msg) |> json.to_string
}

fn message_from_string(json: String) -> Result(Message, _) {
  json.decode(json, decoder)
}

type WebsocketActorState {
  WebsocketActorState(name: Message)
}

type CustomWebsocketMessage {
  SendToClient(message: String)
}

pub fn handle_ws(req: Request(Connection)) -> Response(ResponseData) {
  mist.websocket(
    request: req,
    on_init: fn(_) {
      logging.log(logging.Debug, "Started")
      let ws_subject = process.new_subject()
      let new_selector =
        process.new_selector()
        |> process.selecting(ws_subject, function.identity)

      let state = WebsocketActorState(name: "hello")

      #(state, Some(new_selector))
    },
    on_close: fn(_) { logging.log(logging.Debug, "Closed") },
    handler: handle_message,
  )
}

fn handle_message(
  state: WebsocketActorState,
  connection: WebsocketConnection,
  message: WebsocketMessage(CustomWebsocketMessage),
) -> Next(CustomWebsocketMessage, WebsocketActorState) {
  case message {
    // internal
    Custom(message) -> {
      case message {
        SendToClient(message) -> {
          let message_with_ting = message <> "ting"
          let assert Ok(_) = mist.send_text_frame(connection, message_with_ting)
          state |> actor.continue
        }
      }
    }
    // from browser
    Text(message) -> {
      let parsed_message = case message |> message_from_string {
        Ok(parsed_message) -> {
          parsed_message
        }
        Error(_) -> {
          logging.log(logging.Error, "Failed to parse message: " <> message)
          ChatMessage("Failed to parse message: " <> message, "System")
        }
      }
      case parsed_message {
        
      }
    }
    _ -> {
      logging.log(logging.Info, "Stopping websocket actor in handle_message")
      cleanup(state)
      Stop(Normal)
    }
  }
}

fn cleanup(state: WebsocketActorState) -> WebsocketActorState {
  state
}
