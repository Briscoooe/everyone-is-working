import app/actors/messages.{
  type CustomWebsocketMessage, type RoomActorMessage, ConnectUser,
  DisconnectUser, SendToAll, SendToClient,
}
import gleam/erlang/process.{type Subject}
import gleam/int
import gleam/list
import gleam/otp/actor.{type Next}
import gleam/string
import logging
import shared/src/shared.{type Message, AllCursors, MouseMovement, RoomUpdate}

pub type RoomActorState {
  RoomActorState(
    participants: List(#(String, Subject(CustomWebsocketMessage))),
    cursors: List(#(String, #(Int, Int))),
  )
}

pub fn start() -> Subject(RoomActorMessage) {
  logging.log(logging.Info, "Starting room actor")

  let state = RoomActorState(participants: [], cursors: [])
  let assert Ok(actor) = actor.start(state, handle_message)

  actor
}

fn handle_message(
  message: RoomActorMessage,
  state: RoomActorState,
) -> Next(RoomActorMessage, RoomActorState) {
  case message {
    ConnectUser(user_subject) -> {
      let username = "user" <> int.to_string(int.random(1000))
      let new_participant = #(username, user_subject)
      let new_participants = list.append(state.participants, [new_participant])
      let num_participants = list.length(new_participants)

      let new_cursors = list.append(state.cursors, [#(username, #(0, 0))])
      let new_state =
        RoomActorState(participants: new_participants, cursors: new_cursors)

      send_to_all(new_participants, RoomUpdate(num_participants))
      send_to_all(new_participants, AllCursors(new_cursors))

      logging.log(
        logging.Info,
        "User joined! num participants: " <> num_participants |> int.to_string,
      )

      new_state |> actor.continue
    }
    DisconnectUser(user_subject) -> {
      logging.log(logging.Info, "User DISCONNECTD!!!!")
      let new_participants =
        list.filter(state.participants, fn(p) { p.1 != user_subject })

      // Find the removed username(s)
      let removed_names =
        list.filter_map(state.participants, fn(p) {
          case p.1 == user_subject {
            True -> Ok(p.0)
            False -> Error(Nil)
          }
        })

      let new_cursors =
        list.filter(state.cursors, fn(pair) {
          let #(name, _pos) = pair
          !list.contains(removed_names, name)
        })

      let num_participants = list.length(new_participants)
      send_to_all(new_participants, RoomUpdate(num_participants))
      send_to_all(new_participants, AllCursors(new_cursors))
      // 👈

      logging.log(
        logging.Info,
        "User left! num participants: " <> num_participants |> int.to_string,
      )

      // FIXED: Provide both fields!
      RoomActorState(participants: new_participants, cursors: new_cursors)
      |> actor.continue
    }
    SendToAll(message) -> {
      case message {
        MouseMovement(x, y, author) -> {
          let updated_cursors = list.key_set(state.cursors, author, #(x, y))
          send_to_all(state.participants, AllCursors(updated_cursors))
          RoomActorState(
            participants: state.participants,
            cursors: updated_cursors,
          )
          |> actor.continue
        }
        _ -> {
          send_to_all(state.participants, message)

          state |> actor.continue
        }
      }
    }
  }
}

fn send_to_all(
  participants: List(#(String, Subject(CustomWebsocketMessage))),
  message: Message,
) {
  let num_participants = list.length(participants)
  logging.log(
    logging.Info,
    "Sending to "
      <> num_participants |> int.to_string
      <> " participants: "
      <> string.slice(shared.message_to_string(message), 0, 200),
  )
  list.each(participants, fn(p) { process.send(p.1, SendToClient(message)) })
}
