import { createSignal, type Component } from "solid-js";

const App: Component = () => {
  const [signal, updateThing] = createSignal<string>("hello");
  return (
    <div>
      <header class="text-2xl">{signal()}</header>
      <button onClick={() => updateThing("world")}>update</button>
    </div>
  );
};

export default App;
