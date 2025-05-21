import gleam/dynamic.{type Dynamic}
import gleam/dynamic/decode
import gleam/erlang/process.{type Subject, Normal}
import gleam/function
import gleam/http/request.{type Request}
import gleam/http/response.{type Response}
import gleam/json.{type DecodeError, type Json}
import gleam/option.{type Option, None, Some}
import gleam/otp/actor.{type Next, Stop}
import gleam/result
import logging
import mist.{
  type Connection, type ResponseData, type WebsocketConnection,
  type WebsocketMessage, Custom, Text,
}

import app/actors/messages.{
  type CustomWebsocketMessage, type RoomActorMessage, ConnectUser,
  DisconnectUser, SendToAll, SendToClient,
}
import shared/src/shared.{ChatMessage, MouseMovement}

type WebsocketActorState {
  WebsocketActorState(
    name: Option(String),
    ws_subject: Subject(CustomWebsocketMessage),
    room_subject: Option(Subject(RoomActorMessage)),
  )
}

pub fn handle_ws(
  req: Request(Connection),
  room_subject: Subject(RoomActorMessage),
) -> Response(ResponseData) {
  mist.websocket(
    request: req,
    on_init: fn(_) {
      logging.log(logging.Debug, "Started")
      let ws_subject = process.new_subject()
      let new_selector =
        process.new_selector()
        |> process.selecting(ws_subject, function.identity)

      let state =
        WebsocketActorState(
          name: None,
          ws_subject: ws_subject,
          room_subject: Some(room_subject),
        )

      process.send(room_subject, ConnectUser(ws_subject))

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
  logging.log(logging.Info, "handle message.....: ")
  case message {
    // internal
    Custom(message) -> {
      case message {
        SendToClient(message) -> {
          let message_json = shared.message_to_string(message)
          let assert Ok(_) = mist.send_text_frame(connection, message_json)
          state |> actor.continue
        }
      }
    }
    // from browser
    Text(message) -> {
      logging.log(logging.Info, "Parsing.....: " <> message)
      let parsed_message = case message |> shared.message_from_string {
        Ok(parsed_message) -> {
          parsed_message
        }
        Error(_) -> {
          logging.log(logging.Error, "Failed to parse message: " <> message)
          ChatMessage("Failed to parse message: " <> message, "System")
        }
      }
      case parsed_message {
        ChatMessage(_content, _author) -> {
          {
            use room_subject <- option.then(state.room_subject)
            Some(process.send(room_subject, SendToAll(parsed_message)))
          }
        }
        MouseMovement(_x, _y, _author) -> {
          use room_subject <- option.then(state.room_subject)
          Some(process.send(room_subject, SendToAll(parsed_message)))
        }
        _ -> {
          logging.log(
            logging.Error,
            "Received message is not a ChatMessage: " <> message,
          )
          None
        }
      }
      state |> actor.continue
    }
    _ -> {
      logging.log(logging.Info, "Stopping websocket actor in handle_message")
      cleanup(state)
      Stop(Normal)
    }
  }
}

fn cleanup(state: WebsocketActorState) -> WebsocketActorState {
  case state.room_subject {
    Some(room_subject) -> {
      process.send(room_subject, DisconnectUser(state.ws_subject))
      WebsocketActorState(..state, room_subject: None)
    }
    None -> state
  }

  state
}
