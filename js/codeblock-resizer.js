+function($) {
    'use strict';

    // Resize code blocks to fit the screen width

    var CodeBlockResizer = function(elem) {
        this.$codeBlocks = $(elem);
    };

    CodeBlockResizer.prototype = {
        /**
         * Run main feature
         */
        run: function() {
            var self = this;
            // resize all codeblocks
            self.resize();
            // resize codeblocks when window is resized
            $(window).smartresize(function() {
                self.resize();
            });
            // Measure again when a bilingual post switches language.
            if (window.MutationObserver) {
                var observer = new MutationObserver(function() {
                    requestAnimationFrame(function() { self.resize(); });
                    setTimeout(function() { self.resize(); }, 800);
                });
                $('.article-lang').each(function() {
                    observer.observe(this, { attributes: true, attributeFilter: ['data-show'] });
                });
                $(document).on('click', '.article-lang-toggle', function() {
                    setTimeout(function() { self.resize(); }, 50);
                });
            }
        },

        /**
         * Resize codeblocks
         */
        resize: function() {
            var self = this;
            self.$codeBlocks.each(function() {
                var $gutter = $(this).find('.gutter');
                var $code = $(this).find('.code');
                // A block in the hidden language of a bilingual post measures 0 wide; pinning
                // that width made its code vanish once shown. Leave it to CSS until visible.
                if (!this.offsetWidth) {
                    $code.css('width', '');
                    $code.children('pre').css('width', '');
                    return;
                }
                // get padding of code div
                var codePaddings = $code.width() - $code.innerWidth();
                // code block div width with padding - gutter div with padding + code div padding
                var width = $(this).outerWidth() - $gutter.outerWidth() + codePaddings;
                // apply new width
                $code.css('width', width);
                $code.children('pre').css('width', width);
            });
        }
    };

    $(document).ready(function() {
        // register jQuery function to check if an element has an horizontal scroll bar
        $.fn.hasHorizontalScrollBar = function() {
            return this.get(0).scrollWidth > this.innerWidth();
        };
        var resizer = new CodeBlockResizer('figure.highlight');
        resizer.run();
    });
}(jQuery);
