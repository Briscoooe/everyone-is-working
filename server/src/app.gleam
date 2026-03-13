import app/ws
import gleam/erlang/os
import gleam/erlang/process
import gleam/http/request
import gleam/int
import gleam/result
import mist
import wisp
import wisp/wisp_mist

import app/actors/room_actor
import app/router

pub fn main() {
  wisp.configure_logger()
  let secret_key_base = wisp.random_string(64)
  let room_actor = room_actor.start()

  let port =
    os.get_env("PORT")
    |> result.then(int.parse)
    |> result.unwrap(8000)

  let static_dir =
    os.get_env("STATIC_DIR")
    |> result.unwrap("/app/static")

  let handler = fn(req) { router.handle_request(req, static_dir) }

  let combined_handler = fn(req) {
    case request.path_segments(req) {
      ["ws"] -> ws.handle_ws(req, room_actor)
      _ -> {
        wisp_mist.handler(handler, secret_key_base)(req)
      }
    }
  }

  let assert Ok(_) =
    combined_handler
    |> mist.new
    |> mist.port(port)
    |> mist.start_http

  process.sleep_forever()
}
