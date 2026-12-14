// WebAPIs at play console, DOM APIs, Event APIs
// Global Execution Context executes

console.log("Strat!"); // console API

const btn: any = document.getElementById("myBtn"); // DOM APIs

btn.addEventListener("click", () => { // Event APIs
    console.log("Button clicked!"); 
}); // In this case, we are waiting on user-input so call-back hasn't been added to the task queue
// Once it happens it will go through task queue and then to the call-stack quickly, since there is 
// nothing on the call-stack

console.log("End!");