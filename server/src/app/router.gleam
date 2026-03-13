import app/auth
import app/web
import gleam/http.{Get}
import gleam/int
import gleam/json
import gleam/string_tree
import simplifile
import wisp.{type Request, type Response}

pub fn handle_request(req: Request, static_dir: String) -> Response {
  use req <- web.middleware(req)
  use <- wisp.serve_static(req, under: "/assets", from: static_dir <> "/assets")

  case wisp.path_segments(req) {
    [] -> serve_index(static_dir)
    ["token"] -> issue_token(req)
    ["hello"] -> hello(req)
    _ -> serve_index(static_dir)
  }
}

fn serve_index(static_dir: String) -> Response {
  case simplifile.read(static_dir <> "/index.html") {
    Ok(content) -> {
      let html = string_tree.from_string(content)
      wisp.ok()
      |> wisp.html_body(html)
    }
    Error(_) -> {
      let html = string_tree.from_string("Hello, Joe!")
      wisp.ok()
      |> wisp.html_body(html)
    }
  }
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
