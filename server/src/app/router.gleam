import app/auth
import app/web
import gleam/http.{Get}
import gleam/int
import gleam/json
import gleam/string_tree
import wisp.{type Request, type Response}

pub fn handle_request(req: Request) -> Response {
  use req <- web.middleware(req)

  case wisp.path_segments(req) {
    [] -> home_page(req)
    ["token"] -> issue_token(req)
    ["hello"] -> hello(req)
    _ -> wisp.not_found()
  }
}

fn home_page(req: Request) -> Response {
  use <- wisp.require_method(req, Get)

  let html = string_tree.from_string("Hello, Joe!")
  wisp.ok()
  |> wisp.html_body(html)
}

fn hello(req: Request) -> Response {
  use <- wisp.require_method(req, Get)

  wisp.json_response(
    json.to_string_tree(json.object([#("name", json.string("world"))])),
    200,
  )
}

fn issue_token(req: Request) -> Response {
  use <- wisp.require_method(req, Get)

  let user_id = "user" <> int.to_string(int.random(1000))
  let expiry = 3600
  let token = auth.generate_token(user_id, expiry)
  wisp.json_response(
    json.to_string_tree(
      json.object([
        #("token", json.string(token)),
        #("user_id", json.string(user_id)),
        #("expiry", json.int(expiry)),
      ]),
    ),
    200,
  )
}
