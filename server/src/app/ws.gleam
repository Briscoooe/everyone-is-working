import gleam/erlang/process.{type Subject, Normal}
import gleam/function
import gleam/http/request.{type Request}
import gleam/http/response.{type Response}

import gleam/option.{type Option, None, Some}
import gleam/otp/actor.{type Next}
import logging
import mist.{
  type Connection, type ResponseData, type WebsocketConnection,
  type WebsocketMessage,
}

pub type WebsocketActorState {
  WebsocketActorState(name: String)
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
  _state: WebsocketActorState,
  _connection: WebsocketConnection,
  _message: WebsocketMessage(WebsocketActorState),
) -> Next(WebsocketActorState, WebsocketActorState) {
  todo
}
