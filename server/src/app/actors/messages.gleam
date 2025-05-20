import app/actors/shared.{type Message}
import gleam/erlang/process.{type Subject}

pub type CustomWebsocketMessage {
  SendToClient(message: Message)
}

pub type RoomActorMessage {
  ConnectUser(user_suxbject: Subject(CustomWebsocketMessage))
  DisconnectUser(user_subject: Subject(CustomWebsocketMessage))
  SendToAll(message: Message)
}
