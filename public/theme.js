(function(){

  "use strict";

  const KEY = "ai-commerce-theme";

  function setTheme(theme){

    document.documentElement
      .setAttribute("data-theme", theme);

    const button =
      document.getElementById("themeToggle");

    if(button){

      button.textContent =
        theme === "dark"
          ? "☀"
          : "☾";

      button.title =
        theme === "dark"
          ? "Switch to Premium Light"
          : "Switch to Premium Dark";
    }

    try{
      localStorage.setItem(KEY, theme);
    }catch(e){}
  }


  let saved = null;

  try{
    saved = localStorage.getItem(KEY);
  }catch(e){}


  if(saved !== "light" && saved !== "dark"){

    saved =
      window.matchMedia &&
      window.matchMedia(
        "(prefers-color-scheme: dark)"
      ).matches
        ? "dark"
        : "light";
  }


  setTheme(saved);


  document.addEventListener(
    "click",
    function(e){

      const button =
        e.target.closest("#themeToggle");

      if(!button) return;

      const current =
        document.documentElement
          .getAttribute("data-theme");

      setTheme(
        current === "dark"
          ? "light"
          : "dark"
      );
    }
  );

})();
