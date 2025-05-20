import app/web
import gleam/http.{Get}
import gleam/json
import gleam/string_tree
import wisp.{type Request, type Response}

pub fn handle_request(req: Request) -> Response {
  use req <- web.middleware(req)

  case wisp.path_segments(req) {
    [] -> home_page(req)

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
