import app/auth
import gleam/erlang/process.{type Subject, Normal}
import gleam/function
import gleam/http/request.{type Request}
import gleam/http/response.{type Response}
import gleam/option.{type Option, None, Some}
import gleam/otp/actor.{type Next, Stop}
import logging
import mist.{
  type Connection, type ResponseData, type WebsocketConnection,
  type WebsocketMessage, Custom, Text,
}

import app/actors/messages.{
  type CustomWebsocketMessage, type RoomActorMessage, ConnectUser,
  DisconnectUser, SendToAll, SendToClient,
}
import shared/src/shared.{AuthenticationAttempt, ChatMessage, MouseMovement}

type WebsocketActorState {
  WebsocketActorState(
    name: Option(String),
    ws_subject: Subject(CustomWebsocketMessage),
    room_subject: Option(Subject(RoomActorMessage)),
    authenticated: Bool,
    user_id: String,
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
          authenticated: False,
          user_id: "",
        )

      #(state, Some(new_selector))
    },
    on_close: fn(state: WebsocketActorState) {
      logging.log(logging.Debug, "Closed")
      cleanup(state)
      Nil
    },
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
          actor.continue(state)
        }
      }
    }
    // from browser
    Text(text) -> {
      logging.log(logging.Info, "Parsing.....: " <> text)
      let parsed_message = case text |> shared.message_from_string {
        Ok(parsed_message) -> parsed_message
        Error(_) -> {
          logging.log(logging.Error, "Failed to parse message: " <> text)
          ChatMessage("Failed to parse message: " <> text, "System")
        }
      }
      case state.authenticated {
        False -> {
          // Only accept AuthenticationAttempt!
          case parsed_message {
            AuthenticationAttempt(user_id, expiry, token) -> {
              case auth.verify_token(token, user_id, expiry) {
                True -> {
                  let _ = mist.send_text_frame(connection, "auth success")
                  let new_state =
                    WebsocketActorState(
                      name: state.name,
                      ws_subject: state.ws_subject,
                      room_subject: state.room_subject,
                      authenticated: True,
                      user_id: user_id,
                    )
                  case new_state.room_subject {
                    Some(room_subject) -> {
                      process.send(
                        room_subject,
                        ConnectUser(user_id, state.ws_subject),
                      )
                    }
                    None -> {
                      logging.log(logging.Error, "Room subject not found")
                    }
                  }

                  actor.continue(new_state)
                }
                False -> {
                  logging.log(logging.Error, "Failed to verify token")
                  let _ = mist.send_text_frame(connection, "auth failed")
                  cleanup(state)
                  Stop(Normal)
                }
              }
            }
            _ -> {
              logging.log(logging.Error, "Not authenticated")
              let _ = mist.send_text_frame(connection, "please authenticate")
              cleanup(state)
              Stop(Normal)
            }
          }
        }
        True -> {
          // Authenticated: handle regular messages
          case parsed_message {
            ChatMessage(_content, _author) -> {
              {
                use room_subject <- option.then(state.room_subject)
                Some(process.send(room_subject, SendToAll(parsed_message)))
              }
              actor.continue(state)
            }
            MouseMovement(_x, _y, _author) -> {
              {
                use room_subject <- option.then(state.room_subject)
                Some(process.send(room_subject, SendToAll(parsed_message)))
              }
              actor.continue(state)
            }
            _ -> {
              logging.log(
                logging.Error,
                "Received message is not a ChatMessage or MouseMovement: "
                  <> text,
              )
              actor.continue(state)
            }
          }
        }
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
  case state.room_subject {
    Some(room_subject) -> {
      process.send(room_subject, DisconnectUser(state.ws_subject))
      WebsocketActorState(..state, room_subject: None)
    }
    None -> state
  }

  state
}
