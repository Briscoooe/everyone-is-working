import app/ws
import gleam/erlang/process
import gleam/http/request
import mist
import wisp
import wisp/wisp_mist

import app/actors/room_actor
import app/router

pub fn main() {
  wisp.configure_logger()
  let secret_key_base = wisp.random_string(64)
  let room_actor = room_actor.start()

  let combined_handler = fn(req) {
    case request.path_segments(req) {
      ["ws"] -> ws.handle_ws(req, room_actor)
      _ -> {
        wisp_mist.handler(router.handle_request, secret_key_base)(req)
      }
    }
  }

  let assert Ok(_) =
    combined_handler
    |> mist.new
    |> mist.port(8000)
    |> mist.start_http

  process.sleep_forever()
}
