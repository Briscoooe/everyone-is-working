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

pub type RoomActorMessage {
  ConnectUser(user_subject: Subject(CustomWebsocketMessage))
  DisconnectUser(user_subject: Subject(CustomWebsocketMessage))
  SendToAll(message: Message)
}
