(function(){

"use strict";

document.addEventListener("DOMContentLoaded", () => {


/* =========================================================
   ATMOSPHERE
========================================================= */

if(!document.querySelector(".pm-atmosphere")){

    const atmosphere =
        document.createElement("div");

    atmosphere.className =
        "pm-atmosphere";

    atmosphere.innerHTML = `
        <div class="pm-blob one"></div>
        <div class="pm-blob two"></div>
        <div class="pm-blob three"></div>
    `;

    document.body.prepend(atmosphere);
}


/* =========================================================
   MOUSE FOLLOWER
========================================================= */

if(
    window.matchMedia(
        "(pointer:fine)"
    ).matches
){

    const cursor =
        document.createElement("div");

    const ring =
        document.createElement("div");

    cursor.className =
        "pm-cursor";

    ring.className =
        "pm-cursor-ring";

    document.body.appendChild(cursor);
    document.body.appendChild(ring);


    let mx = innerWidth / 2;
    let my = innerHeight / 2;

    let rx = mx;
    let ry = my;


    window.addEventListener(
        "mousemove",
        e => {

            mx = e.clientX;
            my = e.clientY;

        },
        {passive:true}
    );


    function cursorLoop(){

        rx +=
            (mx - rx) * .16;

        ry +=
            (my - ry) * .16;


        cursor.style.transform =
            `translate3d(
                ${mx}px,
                ${my}px,
                0
            ) translate(-50%,-50%)`;


        ring.style.transform =
            `translate3d(
                ${rx}px,
                ${ry}px,
                0
            ) translate(-50%,-50%)`;


        requestAnimationFrame(
            cursorLoop
        );
    }

    cursorLoop();


    document.addEventListener(
        "mouseover",
        e => {

            if(
                e.target.closest(
                    "button,a,.nav,.quick-source,.review-card"
                )
            ){

                cursor.style.width =
                    "30px";

                cursor.style.height =
                    "30px";

                ring.style.width =
                    "65px";

                ring.style.height =
                    "65px";
            }

        }
    );


    document.addEventListener(
        "mouseout",
        e => {

            if(
                e.target.closest(
                    "button,a,.nav,.quick-source,.review-card"
                )
            ){

                cursor.style.width =
                    "18px";

                cursor.style.height =
                    "18px";

                ring.style.width =
                    "42px";

                ring.style.height =
                    "42px";
            }

        }
    );

}


/* =========================================================
   SCROLL REVEAL
========================================================= */

const revealTargets =
    document.querySelectorAll(
        ".source-hero," +
        ".quick-source," +
        ".review-section," +
        ".ai-section," +
        ".review-card," +
        ".review-count," +
        ".scanner," +
        ".pipeline"
    );


revealTargets.forEach(
    (element,index) => {

        element.classList.add(
            "pm-reveal"
        );

        element.style.transitionDelay =
            `${Math.min(index * 45,350)}ms`;

    }
);


if("IntersectionObserver" in window){

    const observer =
        new IntersectionObserver(
            entries => {

                entries.forEach(
                    entry => {

                        if(entry.isIntersecting){

                            entry.target.classList.add(
                                "pm-visible"
                            );

                            observer.unobserve(
                                entry.target
                            );
                        }

                    }
                );

            },
            {
                threshold:.08
            }
        );


    revealTargets.forEach(
        element =>
            observer.observe(element)
    );

}else{

    revealTargets.forEach(
        element =>
            element.classList.add(
                "pm-visible"
            )
    );

}


/* =========================================================
   3D CARD TILT
========================================================= */

const tiltCards =
    document.querySelectorAll(
        ".quick-source," +
        ".review-card," +
        ".review-count," +
        ".source-hero"
    );


tiltCards.forEach(card => {

    card.classList.add(
        "pm-tilt",
        "pm-shine"
    );


    card.addEventListener(
        "mousemove",
        e => {

            if(
                !window.matchMedia(
                    "(pointer:fine)"
                ).matches
            ) return;


            const rect =
                card.getBoundingClientRect();


            const x =
                (e.clientX - rect.left)
                / rect.width;

            const y =
                (e.clientY - rect.top)
                / rect.height;


            const rotateY =
                (x - .5) * 7;

            const rotateX =
                (.5 - y) * 7;


            card.style.transform =
                `perspective(900px)
                 rotateX(${rotateX}deg)
                 rotateY(${rotateY}deg)
                 translateY(-5px)`;


            card.style.setProperty(
                "--mx",
                `${x * 100}%`
            );

            card.style.setProperty(
                "--my",
                `${y * 100}%`
            );

        },
        {passive:true}
    );


    card.addEventListener(
        "mouseleave",
        () => {

            card.style.transform =
                "";

        }
    );

});


/* =========================================================
   MAGNETIC BUTTONS
========================================================= */

document.querySelectorAll(
    "#scanBtn,.theme-toggle"
).forEach(button => {

    button.classList.add(
        "pm-magnetic"
    );


    button.addEventListener(
        "mousemove",
        e => {

            if(
                !window.matchMedia(
                    "(pointer:fine)"
                ).matches
            ) return;


            const rect =
                button.getBoundingClientRect();


            const x =
                e.clientX -
                rect.left -
                rect.width / 2;

            const y =
                e.clientY -
                rect.top -
                rect.height / 2;


            button.style.transform =
                `translate(
                    ${x * .12}px,
                    ${y * .12}px
                )`;

        }
    );


    button.addEventListener(
        "mouseleave",
        () => {

            button.style.transform =
                "";

        }
    );

});


/* =========================================================
   HEADLINE REVEAL
========================================================= */

document.querySelectorAll(
    "h1"
).forEach(
    heading => {

        heading.classList.add(
            "pm-title-reveal"
        );

    }
);


/* =========================================================
   SOURCE IMAGE PARALLAX
========================================================= */

const hero =
    document.querySelector(
        ".source-hero"
    );

const image =
    document.querySelector(
        ".source-image"
    );


if(hero && image){

    hero.addEventListener(
        "mousemove",
        e => {

            if(
                !window.matchMedia(
                    "(pointer:fine)"
                ).matches
            ) return;


            const rect =
                hero.getBoundingClientRect();


            const x =
                (e.clientX - rect.left)
                / rect.width
                - .5;

            const y =
                (e.clientY - rect.top)
                / rect.height
                - .5;


            image.style.transform =
                `translate(
                    ${x * 12}px,
                    ${y * 10}px
                )
                scale(1.025)`;

        }
    );


    hero.addEventListener(
        "mouseleave",
        () => {

            image.style.transform =
                "";

        }
    );

}


});

})();
