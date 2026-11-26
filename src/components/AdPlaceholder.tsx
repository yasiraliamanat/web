import { useEffect, useRef } from 'react';

interface AdSlotProps {
  position: 'top' | 'middle' | 'bottom';
}

const TOP_AD_HTML = `<!doctype html>
<html>
  <head><meta charset="utf-8" /></head>
  <body style="margin:0;padding:0;display:flex;justify-content:center;align-items:center;background:transparent;">
    <script>
      atOptions = {
        'key' : '9b06c9287122cfda981db2da0804aa14',
        'format' : 'iframe',
        'height' : 90,
        'width' : 728,
        'params' : {}
      };
    </script>
    <script data-cfasync="false" src="https://bicea.org/22/9b06c9287122cfda981db2da0804aa14"></script>
  </body>
</html>`;

const MIDDLE_AD_HTML = `<!doctype html>
<html>
  <head><meta charset="utf-8" /></head>
  <body style="margin:0;padding:0;display:flex;justify-content:center;align-items:center;background:transparent;">
    <script>
      atOptions = {
        'key' : '5d97a53e5f17daa4437cb8e4d41a987e',
        'format' : 'iframe',
        'height' : 250,
        'width' : 300,
        'params' : {}
      };
    </script>
    <script data-cfasync="false" src="https://bicea.org/22/5d97a53e5f17daa4437cb8e4d41a987e"></script>
  </body>
</html>`;

export function AdPlaceholder({ position }: AdSlotProps) {
  const bottomHostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (position !== 'bottom') return;
    const host = bottomHostRef.current;
    if (!host) return;

    const existing = host.querySelector('script[data-ad-bottom="true"]');
    if (existing) return;

    const script = document.createElement('script');
    script.async = true;
    script.setAttribute('fetchpriority', 'high');
    script.setAttribute('data-cfasync', 'false');
    script.setAttribute('data-ad-bottom', 'true');
    script.src = 'https://bicea.org/21/203ed04cd2af762bf5864eded67e61d8';
    host.appendChild(script);

    return () => {
      script.remove();
    };
  }, [position]);

  if (position === 'top') {
    return (
      <aside aria-label="Top Advertisement" className="mx-auto max-w-[1100px] px-4 my-3 flex justify-center">
        <div id="ad-top" className="w-full max-w-[728px] overflow-x-auto flex justify-center">
          <iframe
            title="Top Banner Ad"
            srcDoc={TOP_AD_HTML}
            scrolling="no"
            loading="eager"
            className="w-[728px] h-[90px] border-0 shrink-0"
          />
        </div>
      </aside>
    );
  }

  if (position === 'middle') {
    return (
      <aside aria-label="Middle Advertisement" className="mx-auto max-w-[1100px] px-4 my-5 flex justify-center">
        <div id="ad-middle" className="flex justify-center">
          <iframe
            title="Middle Box Ad"
            srcDoc={MIDDLE_AD_HTML}
            scrolling="no"
            loading="lazy"
            className="w-[300px] h-[250px] border-0"
          />
        </div>
      </aside>
    );
  }

  return (
    <aside aria-label="Bottom Advertisement" className="mx-auto max-w-[1100px] px-4 my-4 text-center">
      <div id="ad-bottom" ref={bottomHostRef} className="flex flex-col items-center justify-center">
        <div id="container-203ed04cd2af762bf5864eded67e61d8" />
      </div>
    </aside>
  );
}
